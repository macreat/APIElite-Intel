"""Spanish, customer-facing messages stored per order on every status change."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...bus import bus
from .models import Notification

MESSAGES: dict[str, str] = {
    "AWAITING_PAYMENT": "Tu pedido fue creado, completa el pago para continuar.",
    "PENDING_OPERATOR": "Tu pedido llegó a la tienda.",
    "IN_PROGRESS": "Un operador está preparando tu pedido.",
    "COMPLETED": "Recarga exitosa.",
    "COMPLETED:bemovil": "Tu trámite quedó listo.",
    "READY_FOR_PICKUP": "Listo para recoger con el código {pickup}.",
    "FAILED": "No se pudo completar: {reason}.",
    "CANCELLED": "El pago expiró.",
    "DELIVERED": "Pedido entregado. ¡Gracias por tu compra!",
    "REFUNDED": "Tu pago fue reembolsado.",
}


def build_message(
    to_status: str, *, pickup: str | None, reason: str | None, service: str | None = None
) -> str | None:
    template = MESSAGES.get(f"{to_status}:{service}") or MESSAGES.get(to_status)
    if template is None:
        return None
    return template.format(pickup=pickup or "", reason=reason or "sin motivo especificado")


async def store_for_order(session: AsyncSession, order_id: str, message: str) -> None:
    session.add(Notification(order_id=order_id, channel="web", message=message))
    await session.commit()


async def list_for_order(session: AsyncSession, order_id: str) -> list[str]:
    result = await session.execute(
        select(Notification.message)
        .where(Notification.order_id == order_id)
        .order_by(Notification.created_at.asc())
    )
    return list(result.scalars().all())


async def _on_status_changed(payload: dict) -> None:
    order = payload["order"]
    to_status = payload["to_status"]
    reason = payload.get("reason")
    if to_status == "AWAITING_PAYMENT" and order.payment_method in ("store", "cod"):
        return  # these orders move straight on; "complete the payment" would mislead
    if to_status == "AWAITING_PAYMENT" and order.payment_method == "transfer":
        message = "Tu pedido fue creado. Haz la transferencia y avísanos para confirmarla."
    else:
        message = build_message(
            to_status, pickup=order.pickup_code, reason=reason, service=order.service
        )
    if message is None:
        return
    # A fresh session bound to the same engine: the publishing session has
    # already committed by the time subscribers run.
    from ...db import AsyncSessionLocal

    async with AsyncSessionLocal() as session:
        await store_for_order(session, order.id, message)


def wire() -> None:
    bus.subscribe("order.status_changed", _on_status_changed)
