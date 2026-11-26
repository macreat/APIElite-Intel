"""Notifications beyond the order page: staff (console bell, speaker, WhatsApp to the store)
and customers (WhatsApp and SMS), driven by order and payment events.

Every outbound WhatsApp or SMS goes through the `outbound_messages` outbox. The request that
causes it only inserts a row; `outbox_loop` delivers it with retries and backoff.
"""

import asyncio
import logging
import re
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ...bus import bus
from ...config import settings
from ...db import AsyncSessionLocal
from ..agent import payloads
from ..orders.models import Order
from .channels import CHANNELS, Attachment
from .models import OutboundMessage, StaffNotification

logger = logging.getLogger("commerce.notify")

SERVICE_LABELS = {
    "topup": "Recarga",
    "print": "Impresión",
    "catalog": "Papelería",
    "bemovil": "Trámite Bemóvil",
}

PAYMENT_LABELS = {
    "store": "paga en la tienda",
    "cod": "contraentrega",
    "transfer": "transferencia",
    "online": "pago en línea",
}

_wake = asyncio.Event()


def money(amount_cop: int) -> str:
    return "$" + f"{amount_cop:,}".replace(",", ".")


def spoken_money(amount_cop: int) -> str:
    return f"{amount_cop:,}".replace(",", ".") + " pesos"


def whatsapp_digits(phone: str | None) -> str | None:
    """A stored Colombian mobile (10 digits) as international digits for WhatsApp and SMS."""
    if not phone:
        return None
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 10 and digits.startswith("3"):
        return f"57{digits}"
    if 10 < len(digits) <= 15:
        return digits
    return None


def masked(phone: str | None) -> str:
    if not phone:
        return ""
    return f"{phone[:3]}***{phone[-4:]}" if len(phone) >= 7 else phone


def tracking_url(code: str) -> str:
    return f"{settings.public_base_url}/pedido/{code}"


# ---------------------------------------------------------------- outbox


async def enqueue(
    session: AsyncSession,
    *,
    channel: str,
    recipient: str | None,
    body: str,
    kind: str,
    order_id: str | None = None,
    attachment_upload_id: str | None = None,
    attachment_name: str | None = None,
    subject: str | None = None,
) -> OutboundMessage | None:
    if not recipient:
        return None
    if channel == "sms":
        body = sms_text(body)
    message = OutboundMessage(
        channel=channel,
        recipient=recipient,
        subject=subject,
        body=body,
        kind=kind,
        order_id=order_id,
        attachment_upload_id=attachment_upload_id,
        attachment_name=attachment_name,
    )
    if not CHANNELS[channel].configured():
        message.status = "skipped"
        message.last_error = f"{channel} channel not configured"
    session.add(message)
    await session.commit()
    if message.status == "pending":
        _wake.set()
    return message


_URL_SENTENCE = re.compile(r"\s*(?:Estado:\s*)?https?://\S+")


def sms_text(body: str) -> str:
    """SMS without links: Colombian carriers filter SMS with URLs from foreign numbers
    (Twilio error 30007). The tracking code in the text is enough to follow the order."""
    return " ".join(_URL_SENTENCE.sub("", body).split())


def _backoff(attempts: int) -> timedelta:
    return timedelta(seconds=min(30 * 2 ** (attempts - 1), 1800))


async def deliver_due(session: AsyncSession, limit: int = 20) -> int:
    """Try every pending message whose time has come. Returns how many were sent."""
    now = datetime.now(UTC)
    result = await session.execute(
        select(OutboundMessage)
        .where(OutboundMessage.status == "pending", OutboundMessage.next_attempt_at <= now)
        .order_by(OutboundMessage.id.asc())
        .limit(limit)
    )
    sent = 0
    for message in result.scalars().all():
        channel = CHANNELS[message.channel]
        if not channel.configured():
            message.status = "skipped"
            message.last_error = f"{message.channel} channel not configured"
            continue
        outcome = await channel.send(
            message.recipient, message.body, _attachment(message), subject=message.subject
        )
        message.attempts += 1
        if outcome.ok:
            message.status = "sent"
            message.sent_at = datetime.now(UTC)
            message.provider_id = outcome.provider_id
            message.last_error = None
            sent += 1
        elif outcome.permanent or message.attempts >= settings.outbox_max_attempts:
            message.status = "failed"
            message.last_error = outcome.error
            logger.warning(
                "message %s to %s failed: %s", message.id, message.channel, outcome.error
            )
        else:
            message.last_error = outcome.error
            message.next_attempt_at = datetime.now(UTC) + _backoff(message.attempts)
    await session.commit()
    return sent


def _attachment(message: OutboundMessage) -> Attachment | None:
    """A fresh signed link to the file for this attempt (links expire after a few minutes)."""
    if not message.attachment_upload_id:
        return None
    from ..printing.service import internal_download_url

    return Attachment(
        url=internal_download_url(message.attachment_upload_id),
        filename=message.attachment_name or "archivo",
    )


async def outbox_loop() -> None:
    while True:
        try:
            async with AsyncSessionLocal() as session:
                await deliver_due(session)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("outbox delivery failed")
        try:
            await asyncio.wait_for(_wake.wait(), timeout=settings.outbox_sweep_interval_s)
        except TimeoutError:
            pass
        _wake.clear()


# ---------------------------------------------------------------- staff


async def notify_staff(
    session: AsyncSession,
    *,
    kind: str,
    title: str,
    body: str = "",
    speak: str | None = None,
    order: Order | None = None,
    whatsapp: bool = False,
) -> StaffNotification:
    notification = StaffNotification(
        kind=kind,
        title=title,
        body=body,
        speak=speak,
        order_id=order.id if order else None,
        tracking_code=order.tracking_code if order else None,
    )
    session.add(notification)
    await session.commit()
    await session.refresh(notification)
    if whatsapp and settings.store_notify_whatsapp:
        text = f"*{title}*\n{body}" if body else f"*{title}*"
        if order is not None:
            text += f"\n{settings.public_base_url}/admin?codigo={order.tracking_code}"
        await enqueue(
            session,
            channel="whatsapp",
            recipient=settings.store_notify_whatsapp,
            body=text,
            kind=f"staff.{kind}",
            order_id=order.id if order else None,
        )
    await bus.publish("staff.notification", {"notification": serialize(notification)})
    return notification


def serialize(notification: StaffNotification) -> dict:
    return {
        "id": notification.id,
        "kind": notification.kind,
        "title": notification.title,
        "body": notification.body,
        "speak": notification.speak,
        "order_id": notification.order_id,
        "tracking_code": notification.tracking_code,
        "created_at": notification.created_at.isoformat(),
        "read_at": notification.read_at.isoformat() if notification.read_at else None,
    }


async def list_staff(session: AsyncSession, limit: int = 50) -> tuple[list[dict], int]:
    result = await session.execute(
        select(StaffNotification).order_by(StaffNotification.id.desc()).limit(limit)
    )
    unread = await session.scalar(
        select(func.count())
        .select_from(StaffNotification)
        .where(StaffNotification.read_at.is_(None))
    )
    return [serialize(n) for n in result.scalars().all()], int(unread or 0)


async def mark_read(session: AsyncSession, notification_id: int | None = None) -> None:
    statement = update(StaffNotification).where(StaffNotification.read_at.is_(None))
    if notification_id is not None:
        statement = statement.where(StaffNotification.id == notification_id)
    await session.execute(statement.values(read_at=datetime.now(UTC)))
    await session.commit()


# ---------------------------------------------------------------- customers


async def notify_customer(
    session: AsyncSession,
    order: Order,
    text: str,
    *,
    kind: str,
    sms: bool = True,
    whatsapp: bool = True,
) -> None:
    recipient = whatsapp_digits(order.customer_phone)
    if recipient is None:
        return
    if whatsapp:
        await enqueue(
            session,
            channel="whatsapp",
            recipient=recipient,
            body=text,
            kind=kind,
            order_id=order.id,
        )
    if sms:
        await enqueue(
            session, channel="sms", recipient=recipient, body=text, kind=kind, order_id=order.id
        )


# ---------------------------------------------------------------- event handlers


async def _describe(session: AsyncSession, order: Order) -> tuple[str, str]:
    """(what, spoken what) for an order: 'Recarga Claro 3001234567', 'Recarga Claro'."""
    label = SERVICE_LABELS.get(order.service, order.service)
    payload = await payloads.build(session, order)
    if order.service == "topup" and payload:
        operator = payload.get("operator_name", "")
        plan = payload.get("plan_name", "")
        return f"{label} {operator} al {payload.get('phone', '')} ({plan})", f"recarga {operator}"
    if order.service == "bemovil" and payload:
        product = payload.get("product_name", "")
        return f"{label}: {product}", f"trámite {product}"
    if order.service == "print" and payload:
        files = payload.get("files", [])
        return f"{label}: {len(files)} archivo(s)", "impresión"
    if order.service == "catalog" and payload:
        items = payload.get("items", [])
        return f"{label}: {len(items)} producto(s)", "pedido de papelería"
    return label, label.lower()


async def _on_status_changed(payload: dict) -> None:
    order: Order = payload["order"]
    from_status = payload["from_status"]
    to_status = payload["to_status"]
    async with AsyncSessionLocal() as session:
        fresh = await session.get(Order, order.id)
        if fresh is None:
            return
        order = fresh
        what, spoken = await _describe(session, order)
        amount = money(order.amount_cop) if order.amount_cop else "por cotizar"
        due = money(order.amount_due_cop)
        code = order.tracking_code

        if to_status == "PENDING_OPERATOR":
            paid = from_status == "AWAITING_PAYMENT" and order.payment_method in (
                "transfer",
                "online",
            )
            if paid:
                title = f"Pago confirmado · {code}"
                speak = f"Pago recibido. {spoken} de {spoken_money(order.amount_due_cop)}."
                kind = "payment_confirmed"
            else:
                title = f"Pedido confirmado · {code}"
                spoken_amount = f" de {spoken_money(order.amount_cop)}" if order.amount_cop else ""
                speak = f"Nuevo pedido confirmado. {spoken}{spoken_amount}."
                kind = "order_confirmed"
            payment = PAYMENT_LABELS.get(order.payment_method, order.payment_method)
            customer = order.customer_name or masked(order.customer_phone) or "cliente"
            await notify_staff(
                session,
                kind=kind,
                title=title,
                body=f"{what} · {amount} · {payment} · {customer}",
                speak=speak,
                order=order,
                whatsapp=True,
            )
            if order.service == "print":
                await _send_print_files(session, order)
            if paid:
                await notify_customer(
                    session,
                    order,
                    f"Elite Intel: recibimos tu pago de {due}. Tu pedido {code} ya está en "
                    f"preparación.{' Pagas el resto al recibirlo.' if order.deposit_cop else ''} "
                    f"Estado: {tracking_url(code)}",
                    kind="customer.payment_confirmed",
                )
            return

        if to_status == "COMPLETED":
            if order.service == "topup":
                text = (
                    f"Elite Intel: {what.lower()} por {amount} fue exitosa. "
                    f"Pedido {code}. ¡Gracias!"
                )
            else:
                text = f"Elite Intel: tu {what.lower()} quedó listo. Pedido {code}. ¡Gracias!"
            await notify_customer(session, order, text, kind="customer.completed")
            return

        if to_status == "READY_FOR_PICKUP":
            await notify_customer(
                session,
                order,
                f"Elite Intel: tu pedido {code} está listo. Recógelo en {settings.store_address} "
                f"con el código de retiro {order.pickup_code}.",
                kind="customer.ready",
            )
            return

        if to_status == "FAILED":
            await notify_customer(
                session,
                order,
                f"Elite Intel: no pudimos completar tu pedido {code}: {payload.get('reason')}. "
                "Escríbenos y lo resolvemos.",
                kind="customer.failed",
            )


PRINT_TYPE_WORDS = {"laser": "Láser", "normal": "Normal", "photo": "Fotográfica"}


async def _send_print_files(session: AsyncSession, order: Order) -> None:
    """Every file of a confirmed print order lands in the store's WhatsApp, ready to print."""
    if not settings.store_notify_whatsapp:
        return
    from ..printing.models import PrintFile, PrintUpload

    rows = (
        await session.execute(
            select(PrintFile, PrintUpload)
            .join(PrintUpload, PrintUpload.id == PrintFile.upload_id)
            .where(PrintFile.order_id == order.id)
            .order_by(PrintFile.id.asc())
        )
    ).all()
    total = len(rows)
    for index, (file, upload) in enumerate(rows, start=1):
        options = [
            PRINT_TYPE_WORDS.get(file.print_type, file.print_type),
            "color" if file.color else "B/N",
            file.size,
            f"{file.copies} copia(s)",
            f"páginas {file.page_range}" if file.page_range else "todas las páginas",
        ]
        if file.paper == "opalina":
            options.append("opalina")
        if file.duplex:
            options.append("doble cara")
        caption = (
            f"Pedido {order.tracking_code} · archivo {index} de {total}\n"
            f"{' · '.join(options)}\nRetiro: código {order.pickup_code}"
        )
        await enqueue(
            session,
            channel="whatsapp",
            recipient=settings.store_notify_whatsapp,
            body=caption,
            kind="staff.print_file",
            order_id=order.id,
            attachment_upload_id=upload.id,
            attachment_name=upload.filename,
        )


async def _on_awaiting_transfer(payload: dict) -> None:
    """A new order paid by transfer: the store hears it and gets it on WhatsApp right away, like
    any other new order, and the customer gets the transfer instructions."""
    async with AsyncSessionLocal() as session:
        order = await session.get(Order, payload["order_id"])
        if order is None:
            return
        what, spoken = await _describe(session, order)
        amount = money(order.amount_cop)
        due = money(order.amount_due_cop)
        rest = money(order.amount_cop - order.amount_due_cop)
        code = order.tracking_code
        if order.deposit_cop:
            share = f"anticipo de {settings.deposit_percent} %: {due} ahora y {rest} al entregar"
        else:
            share = "pago completo"
        customer = order.customer_name or masked(order.customer_phone) or "cliente"
        await notify_staff(
            session,
            kind="awaiting_transfer",
            title=f"Nuevo pedido · espera transferencia · {code}",
            body=f"{what} · {amount} ({share}) · {customer}",
            speak=(
                f"Nuevo pedido. {spoken} de {spoken_money(order.amount_cop)}. "
                f"Espera una transferencia de {spoken_money(order.amount_due_cop)}."
            ),
            order=order,
            whatsapp=True,
        )
        if settings.transfer_account:
            bank = f"{settings.transfer_bank} " if settings.transfer_bank else ""
            if order.deposit_cop:
                how = (
                    f"Aceptaste pagar el {settings.deposit_percent} % del valor total: transfiere "
                    f"{due} a {bank}{settings.transfer_account} con {code} en la descripción y "
                    f"paga los otros {rest} al recibir."
                )
            else:
                how = (
                    f"Transfiere {due} a {bank}{settings.transfer_account} con {code} en la "
                    "descripción."
                )
            await notify_customer(
                session,
                order,
                f"Elite Intel: tu pedido {code} por {amount} quedó registrado. {how} "
                f"Estado: {tracking_url(code)}",
                kind="customer.transfer_instructions",
                sms=False,
            )


async def _on_transfer_reported(payload: dict) -> None:
    async with AsyncSessionLocal() as session:
        order = await session.get(Order, payload["order_id"])
        if order is None:
            return
        what, _ = await _describe(session, order)
        due = order.amount_due_cop
        kind_of = "el anticipo" if order.deposit_cop else "el pago"
        await notify_staff(
            session,
            kind="transfer_reported",
            title=f"Cliente reporta transferencia · {order.tracking_code}",
            body=(
                f"{what} · espera {money(due)} ({kind_of} de {money(order.amount_cop)}). "
                "Verifica el dinero y confirma el pago."
            ),
            speak=(
                f"Revisa la transferencia del pedido {' '.join(order.tracking_code)} "
                f"por {spoken_money(due)}."
            ),
            order=order,
            whatsapp=True,
        )


async def _on_stock_low(payload: dict) -> None:
    async with AsyncSessionLocal() as session:
        await notify_staff(
            session,
            kind="stock_low",
            title=f"Pocas unidades · {payload.get('product_name')}",
            body=f"Quedan {payload.get('stock')} en inventario.",
        )


async def _on_whatsapp_print(payload: dict) -> None:
    async with AsyncSessionLocal() as session:
        await notify_staff(
            session,
            kind="whatsapp_print",
            title=f"Archivo por WhatsApp · ref {payload['reference']}",
            body=payload["summary"],
            # Spoken too: the file arrives in the store's chat, easy to miss at a busy counter.
            speak=(
                "Nueva impresión por WhatsApp. Revisa el chat de la tienda, referencia "
                f"{' '.join(payload['reference'])}."
            ),
        )


def wire() -> None:
    bus.subscribe("order.status_changed", _on_status_changed)
    bus.subscribe("payment.transfer_reported", _on_transfer_reported)
    bus.subscribe("stock.low", _on_stock_low)
    bus.subscribe("print.whatsapp_intent", _on_whatsapp_print)
    bus.subscribe("order.awaiting_transfer", _on_awaiting_transfer)
