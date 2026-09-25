"""orders subscribes to payment outcomes over the bus instead of payments
calling back into orders directly, keeping the two modules decoupled."""

import logging

from ...bus import bus
from ...db import AsyncSessionLocal
from .service import get_order, transition

logger = logging.getLogger("commerce.orders.subscribers")


async def _on_payment_approved(payload: dict) -> None:
    order_id = payload["order_id"]
    async with AsyncSessionLocal() as session:
        order = await get_order(session, order_id)
        if order is None or order.status != "AWAITING_PAYMENT":
            return
        await transition(session, order, "PENDING_OPERATOR", actor_type="payment", source="webhook")


async def _on_payment_declined(payload: dict) -> None:
    order_id = payload["order_id"]
    async with AsyncSessionLocal() as session:
        order = await get_order(session, order_id)
        if order is None or order.status != "AWAITING_PAYMENT":
            return
        await transition(
            session,
            order,
            "CANCELLED",
            actor_type="payment",
            source="webhook",
            reason="payment declined",
        )


def wire() -> None:
    bus.subscribe("payment.approved", _on_payment_approved)
    bus.subscribe("payment.declined", _on_payment_declined)
