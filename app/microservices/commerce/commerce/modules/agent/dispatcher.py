"""Pushes `order.dispatch` to the online agent and resends unacked dispatches."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...bus import bus
from ...config import settings
from ...db import AsyncSessionLocal
from ..orders.models import Order
from ..orders.service import mark_dispatched
from . import payloads
from .hub import hub

logger = logging.getLogger("commerce.agent.dispatcher")


async def _build_dispatch_frame(session: AsyncSession, order: Order) -> dict:
    payload = await payloads.build(session, order)
    return {
        "type": "order.dispatch",
        "order_id": order.id,
        "service": order.service,
        "payload": payload,
        "idempotency_key": order.idempotency_key,
        "issued_at": datetime.now(UTC).isoformat(),
    }


async def dispatch_order(session: AsyncSession, order: Order) -> bool:
    """Send order.dispatch to the online agent, if any. Returns True if sent."""
    if not hub.is_online():
        return False
    frame = await _build_dispatch_frame(session, order)
    sent = await hub.send_to_online(frame)
    if sent:
        await mark_dispatched(session, order)
    return sent


async def pending_orders(session: AsyncSession) -> list[Order]:
    """PENDING_OPERATOR orders plus IN_PROGRESS orders never acked, oldest first."""
    result = await session.execute(
        select(Order)
        .where(
            or_(
                Order.status == "PENDING_OPERATOR",
                (Order.status == "IN_PROGRESS") & (Order.acked_at.is_(None)),
            )
        )
        .order_by(Order.created_at.asc())
    )
    return list(result.scalars().all())


async def replay_on_hello(session: AsyncSession) -> None:
    for order in await pending_orders(session):
        await dispatch_order(session, order)


async def _on_status_changed(payload: dict) -> None:
    order = payload["order"]
    if payload["to_status"] != "PENDING_OPERATOR":
        return
    async with AsyncSessionLocal() as session:
        fresh = await session.get(Order, order.id)
        if fresh is not None:
            await dispatch_order(session, fresh)


async def resend_unacked_loop() -> None:
    while True:
        try:
            if hub.is_online():
                async with AsyncSessionLocal() as session:
                    cutoff = datetime.now(UTC) - timedelta(
                        seconds=settings.agent_resend_sweep_interval_s
                    )
                    for order in await pending_orders(session):
                        if order.dispatched_at is None or order.dispatched_at < cutoff:
                            await dispatch_order(session, order)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("agent resend sweep failed")
        await asyncio.sleep(settings.agent_resend_sweep_interval_s)


def wire() -> None:
    bus.subscribe("order.status_changed", _on_status_changed)
