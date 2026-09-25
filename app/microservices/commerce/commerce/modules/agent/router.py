import logging

from fastapi import APIRouter, Depends, Query, Response, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from ...bus import bus
from ...config import settings
from ...db import AsyncSessionLocal, get_session
from ...errors import ApiError
from ..orders.models import Order
from ..orders.service import transition
from ..printing.models import PrintUpload
from ..printing.service import get_download
from . import dispatcher, service
from .hub import hub
from .models import ProcessedResult

logger = logging.getLogger("commerce.agent.router")

ws_router = APIRouter(tags=["agent"])
files_router = APIRouter(tags=["agent"])

RESULT_STATUS_MAP = {"COMPLETED", "READY_FOR_PICKUP", "FAILED"}


async def _handle_hello(websocket: WebSocket, msg: dict) -> str | None:
    token = msg.get("token")
    async with AsyncSessionLocal() as session:
        device = await service.authenticate(session, token) if token else None
        if device is None:
            await websocket.close(code=4401)
            return None
        await hub.connect(device.id, websocket)
        await service.touch_last_seen(session, device.id)
        await websocket.send_json(
            {
                "type": "welcome",
                "device_id": device.id,
                "heartbeat_interval_s": settings.agent_heartbeat_interval_s,
            }
        )
        await dispatcher.replay_on_hello(session)
        await bus.publish(
            "agent.status", {"online": True, "device_id": device.id, "device_name": device.name}
        )
        return device.id


async def _handle_heartbeat(device_id: str | None) -> None:
    if device_id is None:
        return
    async with AsyncSessionLocal() as session:
        await service.touch_last_seen(session, device_id)


async def _handle_ack(device_id: str | None, msg: dict, websocket: WebSocket) -> None:
    order_id = msg.get("order_id")
    async with AsyncSessionLocal() as session:
        order = await session.get(Order, order_id)
        if order is None:
            await websocket.send_json(
                {"type": "error", "code": "not_found", "message": "Order not found."}
            )
            return
        if order.status != "PENDING_OPERATOR":
            return  # already acked / advanced: idempotent no-op
        await transition(
            session, order, "IN_PROGRESS", actor_type="agent", actor_id=device_id, source="agent"
        )


async def _handle_result(device_id: str | None, msg: dict, websocket: WebSocket) -> None:
    result_id = msg.get("result_id")
    order_id = msg.get("order_id")
    to_status = msg.get("status")
    reason = msg.get("reason")
    confirmed = msg.get("operator_confirmed") is True

    if not confirmed:
        await websocket.send_json(
            {
                "type": "error",
                "code": "operator_confirmation_required",
                "message": "order.result requires operator_confirmed: true.",
            }
        )
        return

    if to_status not in RESULT_STATUS_MAP:
        await websocket.send_json(
            {"type": "error", "code": "invalid_status", "message": "Unsupported result status."}
        )
        return

    async with AsyncSessionLocal() as session:
        existing = await session.get(ProcessedResult, result_id)
        if existing is not None:
            await websocket.send_json(
                {"type": "order.result.accepted", "result_id": result_id, "order_id": order_id}
            )
            return

        order = await session.get(Order, order_id)
        if order is None:
            await websocket.send_json(
                {"type": "error", "code": "not_found", "message": "Order not found."}
            )
            return

        try:
            await transition(
                session,
                order,
                to_status,
                actor_type="agent",
                actor_id=device_id,
                source="agent",
                reason=reason,
            )
        except ApiError as exc:
            await websocket.send_json({"type": "error", "code": exc.code, "message": exc.message})
            return

        session.add(ProcessedResult(result_id=result_id, order_id=order_id))
        await session.commit()

    await websocket.send_json(
        {"type": "order.result.accepted", "result_id": result_id, "order_id": order_id}
    )


@ws_router.websocket("/agent/ws")
async def agent_ws(websocket: WebSocket):
    await websocket.accept()
    device_id: str | None = None
    try:
        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type")
            if msg_type == "hello":
                device_id = await _handle_hello(websocket, msg)
                if device_id is None:
                    return
            elif msg_type == "heartbeat":
                await _handle_heartbeat(device_id)
            elif msg_type == "order.ack":
                await _handle_ack(device_id, msg, websocket)
            elif msg_type == "order.result":
                await _handle_result(device_id, msg, websocket)
            else:
                await websocket.send_json(
                    {
                        "type": "error",
                        "code": "unknown_type",
                        "message": f"Unknown type {msg_type!r}.",
                    }
                )
    except WebSocketDisconnect:
        pass
    finally:
        if device_id is not None:
            hub.disconnect(device_id, websocket)
            await bus.publish("agent.status", {"online": False, "device_id": device_id})


@files_router.get("/agent/files/{upload_id}")
async def download_file(
    upload_id: str,
    exp: int = Query(...),
    sig: str = Query(...),
    session: AsyncSession = Depends(get_session),
):
    data = await get_download(session, upload_id, exp, sig)
    upload = await session.get(PrintUpload, upload_id)
    media_type = "application/octet-stream"
    if upload is not None:
        media_type = upload.content_type or media_type
    return Response(content=data, media_type=media_type)
