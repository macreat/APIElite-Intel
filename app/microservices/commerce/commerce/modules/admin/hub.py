"""Broadcasts order and agent events to every connected admin console."""

import logging
from datetime import UTC, datetime

import jwt
from fastapi import WebSocket

from ...bus import bus
from ...db import AsyncSessionLocal
from ...security import decode_token
from ..orders.models import Order
from .views import staff_order

logger = logging.getLogger("commerce.admin.hub")


class AdminHub:
    def __init__(self) -> None:
        self._sockets: set[WebSocket] = set()

    def add(self, websocket: WebSocket) -> None:
        self._sockets.add(websocket)

    def remove(self, websocket: WebSocket) -> None:
        self._sockets.discard(websocket)

    async def broadcast(self, message: dict) -> None:
        dead = []
        for socket in list(self._sockets):
            try:
                await socket.send_json(message)
            except Exception:
                dead.append(socket)
        for socket in dead:
            self._sockets.discard(socket)

    def clear(self) -> None:
        self._sockets.clear()


hub = AdminHub()


def authenticate_admin_token(token: str) -> bool:
    try:
        payload = decode_token(token)
    except jwt.InvalidTokenError:
        return False
    return payload.get("role") in ("operator", "admin") and payload.get("type") == "access"


async def _order_summary(order) -> dict:
    # Same shape as GET /admin/orders, so the console can merge events directly.
    async with AsyncSessionLocal() as session:
        fresh = await session.get(Order, order.id)
        return await staff_order(session, fresh or order)


async def _on_order_created(payload: dict) -> None:
    order = payload["order"]
    await hub.broadcast({"type": "order.created", "order": await _order_summary(order)})


async def _on_status_changed(payload: dict) -> None:
    order = payload["order"]
    await hub.broadcast(
        {
            "type": "order.status_changed",
            "order": await _order_summary(order),
            "from_status": payload["from_status"],
            "to_status": payload["to_status"],
        }
    )


async def _on_stock_low(payload: dict) -> None:
    alert = {**payload, "created_at": datetime.now(UTC).isoformat()}
    await hub.broadcast({"type": "stock.low", "alert": alert})


async def _on_agent_status(payload: dict) -> None:
    # Same shape as GET /admin/agent.
    device = (
        {"id": payload["device_id"], "name": payload.get("device_name")}
        if payload.get("device_id")
        else None
    )
    agent = {
        "online": payload["online"],
        "last_seen_at": datetime.now(UTC).isoformat(),
        "device": device,
    }
    await hub.broadcast({"type": "agent.status", "agent": agent})


async def _on_staff_notification(payload: dict) -> None:
    await hub.broadcast({"type": "notification", "notification": payload["notification"]})


def wire() -> None:
    bus.subscribe("staff.notification", _on_staff_notification)
    bus.subscribe("order.created", _on_order_created)
    bus.subscribe("order.status_changed", _on_status_changed)
    bus.subscribe("stock.low", _on_stock_low)
    bus.subscribe("agent.status", _on_agent_status)
