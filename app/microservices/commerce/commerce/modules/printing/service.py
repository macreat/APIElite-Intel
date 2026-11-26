from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...bus import bus
from ...config import settings
from ...errors import ApiError
from ...security import generate_tracking_code, sign_path, verify_signed_path
from ..agent import payloads as agent_payloads
from ..orders.models import Order
from ..orders.service import create_order, find_by_idempotency_key
from ..payments.service import start_payment
from .models import PrintFile, PrintRate, PrintUpload, WhatsAppPrintIntent
from .pages import MAX_UPLOAD_BYTES, count_pdf_pages, count_printed_pages, detect_kind
from .schemas import FileOptionsIn, QuoteFileOut, WhatsAppIntentIn
from .storage import storage

UPLOAD_URL_TTL_S = 600
DOWNLOAD_URL_TTL_S = 300

API_PREFIX = "/api/v1"


def _upload_path(upload_id: str) -> str:
    return f"{API_PREFIX}/print-jobs/uploads/{upload_id}"


def _download_path(upload_id: str) -> str:
    return f"{API_PREFIX}/agent/files/{upload_id}"


async def create_upload_slot(
    session: AsyncSession, *, filename: str, content_type: str, size_bytes: int
) -> tuple[str, str, datetime]:
    if size_bytes > MAX_UPLOAD_BYTES:
        raise ApiError(
            "file_too_large",
            413,
            "El archivo pesa más de 25 MB. Comprímelo o envíalo por WhatsApp.",
            "size_bytes",
        )

    upload_id = str(ULID())
    upload = PrintUpload(
        id=upload_id,
        filename=filename,
        content_type=content_type,
        size_bytes=size_bytes,
        storage_key=upload_id,
    )
    session.add(upload)
    await session.commit()

    sig, exp = sign_path(_upload_path(upload_id), UPLOAD_URL_TTL_S)
    upload_url = f"{settings.public_base_url}{_upload_path(upload_id)}?exp={exp}&sig={sig}"
    return upload_id, upload_url, datetime.fromtimestamp(exp, tz=UTC)


async def receive_upload(
    session: AsyncSession, upload_id: str, exp: int, sig: str, data: bytes
) -> PrintUpload:
    if not verify_signed_path(_upload_path(upload_id), exp, sig):
        raise ApiError(
            "unauthorized",
            401,
            "El enlace para subir el archivo venció. Vuelve a elegir el archivo.",
        )

    upload = await session.get(PrintUpload, upload_id)
    if upload is None:
        raise ApiError("not_found", 404, "No encontramos esa subida. Vuelve a elegir el archivo.")

    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(
            "file_too_large",
            413,
            "El archivo pesa más de 25 MB. Comprímelo o envíalo por WhatsApp.",
            "size_bytes",
        )

    kind = detect_kind(data)
    if kind is None:
        raise ApiError(
            "unsupported_media_type",
            415,
            "Ese archivo no es un PDF, Word (.docx), JPG o PNG válido. "
            "Guárdalo como PDF o envíalo por WhatsApp.",
        )

    pages = None
    if kind == "pdf":
        # None for a damaged or password-locked PDF: priced at the counter, like Word files.
        pages = count_pdf_pages(data)
    elif kind in ("jpg", "png"):
        pages = 1
    # docx: pages stays None (estimated at operator validation)

    storage.save(upload.storage_key, data)
    upload.kind = kind
    upload.pages = pages
    upload.size_bytes = len(data)
    session.add(upload)
    await session.commit()
    await session.refresh(upload)
    return upload


PRINT_TYPE_LABELS = {"laser": "Láser", "normal": "Normal", "photo": "Fotográfica"}
SIZES_BY_TYPE = {
    "laser": ("carta", "oficio"),
    "normal": ("carta", "oficio"),
    "photo": ("10x15", "carta"),
}


def validate_options(opt: FileOptionsIn) -> None:
    sizes = SIZES_BY_TYPE[opt.print_type]
    if opt.size not in sizes:
        raise ApiError(
            "invalid_size",
            422,
            f"{PRINT_TYPE_LABELS[opt.print_type]} printing uses sizes {', '.join(sizes)}.",
            "size",
        )
    if opt.paper == "opalina" and opt.print_type != "laser":
        raise ApiError("invalid_paper", 422, "Opalina paper is only for laser printing.", "paper")
    if opt.print_type == "photo" and opt.duplex:
        raise ApiError("invalid_duplex", 422, "Photo prints are single-sided.", "duplex")


def rate_key(opt: FileOptionsIn) -> str:
    if opt.print_type == "photo":
        return f"photo_{opt.size}"
    ink = "color" if opt.color else "bw"
    if opt.print_type == "laser":
        return f"laser_{ink}_{opt.size}"
    return f"{ink}_{opt.size}"  # normal keeps the original keys


async def _rate(session: AsyncSession, key: str) -> PrintRate:
    rate = await session.get(PrintRate, key)
    if rate is None:
        raise ApiError("not_found", 404, f"No print rate configured for {key}.", "size")
    return rate


async def price_option(
    session: AsyncSession, upload: PrintUpload, opt: FileOptionsIn
) -> tuple[int | None, int | None]:
    validate_options(opt)
    printed_pages = count_printed_pages(opt.page_range, upload.pages)
    if printed_pages is None:
        return None, None
    rate = await _rate(session, rate_key(opt))
    total_printed = printed_pages * opt.copies
    subtotal = total_printed * rate.price_cop
    if opt.duplex:
        duplex_rate = await session.get(PrintRate, "duplex_extra")
        if duplex_rate is not None:
            subtotal += duplex_rate.price_cop * total_printed
    if opt.print_type == "laser" and opt.paper == "opalina":
        opalina = await _rate(session, "opalina_extra")
        subtotal += opalina.price_cop * total_printed
    return printed_pages, subtotal


async def quote(
    session: AsyncSession, files: list[FileOptionsIn]
) -> tuple[list[QuoteFileOut], int, bool]:
    out: list[QuoteFileOut] = []
    total = 0
    estimated = False
    for opt in files:
        upload = await session.get(PrintUpload, opt.upload_id)
        if upload is None:
            raise ApiError("not_found", 404, f"Upload {opt.upload_id} not found.", "upload_id")
        printed_pages, subtotal = await price_option(session, upload, opt)
        if subtotal is None:
            estimated = True
        else:
            total += subtotal
        out.append(
            QuoteFileOut(upload_id=opt.upload_id, printed_pages=printed_pages, subtotal=subtotal)
        )
    return out, total, estimated


async def create_print_job(
    session: AsyncSession,
    *,
    files: list[FileOptionsIn],
    payment_method: str,
    idempotency_key: str,
    customer_name: str | None,
    customer_phone: str | None,
    customer_id: str | None = None,
    deposit: bool = False,
    bonus_code: str | None = None,
) -> tuple[Order, str | None, bool]:
    existing = await find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing, None, False

    if not files:
        raise ApiError("no_files", 422, "At least one file is required.", "files")

    quoted, total, estimated = await quote(session, files)

    order = await create_order(
        session,
        service="print",
        amount_cop=total,
        payment_method=payment_method,
        idempotency_key=idempotency_key,
        customer_id=customer_id,
        customer_name=customer_name,
        customer_phone=customer_phone,
        with_pickup_code=True,
        deposit=deposit,
        bonus_code=bonus_code,
    )

    for opt, priced in zip(files, quoted, strict=True):
        session.add(
            PrintFile(
                order_id=order.id,
                upload_id=opt.upload_id,
                copies=opt.copies,
                page_range=opt.page_range,
                printed_pages=priced.printed_pages,
                color=opt.color,
                size=opt.size,
                duplex=opt.duplex,
                subtotal_cop=priced.subtotal,
                print_type=opt.print_type,
                paper=opt.paper if opt.print_type == "laser" else "bond",
            )
        )
    await session.commit()

    order, checkout_url = await start_payment(session, order)

    return order, checkout_url, estimated


def internal_download_url(upload_id: str) -> str:
    """Signed link for services on the compose network (the WhatsApp bot)."""
    sig, exp = sign_path(_download_path(upload_id), DOWNLOAD_URL_TTL_S)
    return f"{settings.commerce_internal_url}{_download_path(upload_id)}?exp={exp}&sig={sig}"


async def signed_download_url(upload_id: str) -> str:
    sig, exp = sign_path(_download_path(upload_id), DOWNLOAD_URL_TTL_S)
    return f"{settings.public_base_url}{_download_path(upload_id)}?exp={exp}&sig={sig}"


async def get_download(session: AsyncSession, upload_id: str, exp: int, sig: str) -> bytes:
    if not verify_signed_path(_download_path(upload_id), exp, sig):
        raise ApiError("unauthorized", 401, "Invalid or expired download URL.")
    upload = await session.get(PrintUpload, upload_id)
    if upload is None or upload.purged_at is not None:
        raise ApiError("not_found", 404, "File not found.")
    return storage.read(upload.storage_key)


async def list_rates(session: AsyncSession) -> list[PrintRate]:
    result = await session.execute(select(PrintRate))
    return list(result.scalars().all())


async def purge_expired_uploads(session: AsyncSession, retention_days: int) -> int:
    cutoff = datetime.now(UTC) - timedelta(days=retention_days)
    result = await session.execute(
        select(PrintUpload).where(PrintUpload.created_at < cutoff, PrintUpload.purged_at.is_(None))
    )
    count = 0
    for upload in result.scalars().all():
        storage.delete(upload.storage_key)
        upload.purged_at = datetime.now(UTC)
        session.add(upload)
        count += 1
    if count:
        await session.commit()
    return count


async def dispatch_payload(session: AsyncSession, order: Order) -> dict:
    result = await session.execute(select(PrintFile).where(PrintFile.order_id == order.id))
    files_out = []
    for file in result.scalars().all():
        upload = await session.get(PrintUpload, file.upload_id)
        files_out.append(
            {
                "file_id": file.upload_id,
                "filename": upload.filename if upload else file.upload_id,
                "download_url": await signed_download_url(file.upload_id),
                "copies": file.copies,
                "page_range": file.page_range,
                "color": file.color,
                "size": file.size,
                "duplex": file.duplex,
                "print_type": file.print_type,
                "paper": file.paper,
            }
        )
    return {"pickup_code": order.pickup_code, "files": files_out}


def describe_choice(print_type: str, color: bool, paper: str) -> str:
    parts = [f"Impresión {PRINT_TYPE_LABELS[print_type].lower()}"]
    if print_type != "photo":
        parts.append("a color" if color else "en blanco y negro")
    if print_type == "laser" and paper == "opalina":
        parts.append("en opalina")
    return " ".join(parts)


async def create_whatsapp_intent(
    session: AsyncSession, body: WhatsAppIntentIn
) -> tuple[WhatsAppPrintIntent, str]:
    """Record that a customer sends the file over WhatsApp, with the type chosen before sending.
    The reference goes in the pre-typed message, so the chat can be traced in the console."""
    paper = body.paper if body.print_type == "laser" else "bond"
    color = True if body.print_type == "photo" else body.color
    for _ in range(20):
        reference = f"W{generate_tracking_code(5)}"
        exists = await session.execute(
            select(WhatsAppPrintIntent).where(WhatsAppPrintIntent.reference == reference)
        )
        if exists.scalar_one_or_none() is None:
            break
    intent = WhatsAppPrintIntent(
        reference=reference,
        print_type=body.print_type,
        color=color,
        paper=paper,
        customer_name=(body.customer_name or "").strip() or None,
    )
    session.add(intent)
    await session.commit()
    choice = describe_choice(body.print_type, color, paper)
    message = f"Hola Elite Intel, quiero imprimir este documento. {choice}. Referencia {reference}."
    who = f" · {intent.customer_name}" if intent.customer_name else ""
    await bus.publish(
        "print.whatsapp_intent", {"reference": reference, "summary": f"{choice}{who}"}
    )
    return intent, message


def wire() -> None:
    agent_payloads.register("print", dispatch_payload)
