from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...config import settings
from ...errors import ApiError
from ...security import sign_path, verify_signed_path
from ..agent import payloads as agent_payloads
from ..orders.models import Order
from ..orders.service import create_order, find_by_idempotency_key, transition
from ..payments.service import create_checkout
from .models import PrintFile, PrintRate, PrintUpload
from .pages import MAX_UPLOAD_BYTES, count_pdf_pages, count_printed_pages, detect_kind
from .schemas import FileOptionsIn, QuoteFileOut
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
        raise ApiError("file_too_large", 413, "File exceeds the 25 MB limit.", "size_bytes")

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
        raise ApiError("unauthorized", 401, "Invalid or expired upload URL.")

    upload = await session.get(PrintUpload, upload_id)
    if upload is None:
        raise ApiError("not_found", 404, "Upload not found.")

    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError("file_too_large", 413, "File exceeds the 25 MB limit.", "size_bytes")

    kind = detect_kind(data)
    if kind is None:
        raise ApiError(
            "unsupported_media_type", 415, "File content does not match an accepted type."
        )

    pages = None
    if kind == "pdf":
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


async def _rate_for(session: AsyncSession, color: bool, size: str) -> PrintRate:
    key = f"{'color' if color else 'bw'}_{size}"
    rate = await session.get(PrintRate, key)
    if rate is None:
        raise ApiError("not_found", 404, f"No print rate configured for {key}.", "size")
    return rate


async def price_option(
    session: AsyncSession, upload: PrintUpload, opt: FileOptionsIn
) -> tuple[int | None, int | None]:
    printed_pages = count_printed_pages(opt.page_range, upload.pages)
    if printed_pages is None:
        return None, None
    rate = await _rate_for(session, opt.color, opt.size)
    total_printed = printed_pages * opt.copies
    subtotal = total_printed * rate.price_cop
    if opt.duplex:
        duplex_rate = await session.get(PrintRate, "duplex_extra")
        if duplex_rate is not None:
            subtotal += duplex_rate.price_cop * total_printed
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
            )
        )
    await session.commit()

    checkout_url = None
    if payment_method == "online":
        _, checkout_url = await create_checkout(session, order.id)
    else:
        order = await transition(
            session, order, "PENDING_OPERATOR", actor_type="customer", source="checkout"
        )

    return order, checkout_url, estimated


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
            }
        )
    return {"pickup_code": order.pickup_code, "files": files_out}


def wire() -> None:
    agent_payloads.register("print", dispatch_payload)
