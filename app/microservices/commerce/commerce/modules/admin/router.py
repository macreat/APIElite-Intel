from datetime import date as date_cls

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..agent import service as agent_service
from ..auth.dependencies import CurrentUser, require_roles
from ..catalog.service import list_active_alerts
from ..notify.service import notify_customer
from ..orders.models import Order
from ..orders.schemas import AdminOrderPatch
from ..orders.service import daily_report, transition
from .hub import authenticate_admin_token
from .hub import hub as admin_hub
from .schemas import AgentDeviceCreate, AgentDeviceIssued, AgentDeviceOut, StaffOrderOut
from .views import staff_order

router = APIRouter(prefix="/admin", tags=["admin"])
_staff = require_roles("operator", "admin")
_admin = require_roles("admin")


@router.get("/orders", response_model=list[StaffOrderOut])
async def list_orders(
    service: str | None = Query(default=None),
    status: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=40),
    page: int = Query(1, ge=1),
    session: AsyncSession = Depends(get_session),
    _=Depends(_staff),
):
    query = select(Order)
    if service:
        query = query.where(Order.service == service)
    if status:
        query = query.where(Order.status == status)
    if q:
        # The tracking code the customer reads at the counter, or part of their phone.
        term = q.strip()
        digits = "".join(ch for ch in term if ch.isdigit())
        conditions = [Order.tracking_code == term.upper()]
        if len(digits) >= 4:
            conditions.append(Order.customer_phone.contains(digits))
        query = query.where(or_(*conditions))
    query = query.order_by(Order.created_at.desc()).offset((page - 1) * 50).limit(50)
    result = await session.execute(query)
    return [await staff_order(session, o) for o in result.scalars().all()]


# Statuses that finish an order for the customer: a farewell message may go with them.
CLOSING_STATUSES = {"COMPLETED", "READY_FOR_PICKUP", "DELIVERED"}


@router.patch("/orders/{order_id}", response_model=StaffOrderOut)
async def patch_order(
    order_id: str,
    body: AdminOrderPatch,
    claims: CurrentUser = Depends(_staff),
    session: AsyncSession = Depends(get_session),
):
    order = await session.get(Order, order_id)
    if order is None:
        raise ApiError("not_found", 404, "Order not found.")
    order = await transition(
        session,
        order,
        body.status,
        actor_type=claims.role,
        actor_id=claims.id,
        source="admin_panel",
        reason=body.reason,
        pickup_code=body.pickup_code,
    )
    message = (body.customer_message or "").strip()
    if message and body.status in CLOSING_STATUSES:
        order.closing_message = message
        session.add(order)
        await session.commit()
        await session.refresh(order)
        await notify_customer(
            session,
            order,
            f"Elite Intel, pedido {order.tracking_code}: {message}",
            kind="customer.closing_message",
        )
    return await staff_order(session, order)


@router.get("/agent")
async def agent_status(session: AsyncSession = Depends(get_session), _=Depends(_staff)):
    devices = await agent_service.list_devices(session)
    active = next((d for d in devices if d.revoked_at is None), None)
    if active is None:
        return {"online": False, "last_seen_at": None, "device": None}
    return await agent_service.status(session, active.id)


@router.post("/agent-devices", response_model=AgentDeviceIssued)
async def create_agent_device(
    body: AgentDeviceCreate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    device, token = await agent_service.create_device(session, body.name)
    return AgentDeviceIssued(id=device.id, name=device.name, token=token)


@router.get("/agent-devices", response_model=list[AgentDeviceOut])
async def list_agent_devices(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    devices = await agent_service.list_devices(session)
    return [
        AgentDeviceOut(
            id=d.id,
            name=d.name,
            revoked=d.revoked_at is not None,
            last_seen_at=d.last_seen_at.isoformat() if d.last_seen_at else None,
        )
        for d in devices
    ]


@router.delete("/agent-devices/{device_id}")
async def revoke_agent_device(
    device_id: str, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    device = await agent_service.revoke_device(session, device_id)
    if device is None:
        raise ApiError("not_found", 404, "Device not found.")
    return {"id": device.id, "revoked": True}


@router.get("/alerts/stock")
async def stock_alerts(session: AsyncSession = Depends(get_session), _=Depends(_staff)):
    return await list_active_alerts(session)


@router.get("/reports/daily")
async def report_daily(
    date: str = Query(...), session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    parsed = date_cls.fromisoformat(date)
    return await daily_report(session, parsed)


ws_router = APIRouter(tags=["admin"])


@ws_router.websocket("/admin/ws")
async def admin_ws(websocket: WebSocket):
    await websocket.accept()
    authed = False
    try:
        first = await websocket.receive_json()
        if first.get("type") == "auth" and authenticate_admin_token(first.get("token", "")):
            authed = True
            admin_hub.add(websocket)
        else:
            await websocket.close(code=4401)
            return
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        if authed:
            admin_hub.remove(websocket)
