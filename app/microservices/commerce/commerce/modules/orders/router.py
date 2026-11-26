from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..auth.dependencies import CurrentUser, get_current_claims
from ..notifications.service import list_for_order
from ..payments.service import report_transfer, transfer_details
from .models import Order
from .schemas import OrderEventOut, OrderOut, OrderTrackOut
from .service import mask_phone

router = APIRouter(tags=["orders"])


async def _get_order_or_404(session: AsyncSession, order_id: str) -> Order:
    order = await session.get(Order, order_id)
    if order is None:
        raise ApiError("not_found", 404, "Order not found.")
    return order


async def _by_tracking_code(session: AsyncSession, tracking_code: str) -> Order:
    result = await session.execute(
        select(Order).where(Order.tracking_code == tracking_code.strip().upper())
    )
    order = result.scalar_one_or_none()
    if order is None:
        raise ApiError("not_found", 404, "Order not found.")
    return order


async def _track_view(session: AsyncSession, order: Order) -> OrderTrackOut:
    notifications = await list_for_order(session, order.id)
    awaiting_transfer = order.payment_method == "transfer" and order.status == "AWAITING_PAYMENT"
    return OrderTrackOut(
        tracking_code=order.tracking_code,
        service=order.service,
        status=order.status,
        amount_cop=order.amount_cop,
        payment_method=order.payment_method,
        deposit_cop=order.deposit_cop,
        amount_due_cop=order.amount_due_cop,
        pickup_code=order.pickup_code,
        customer_phone_masked=mask_phone(order.customer_phone),
        timeline=[OrderEventOut.model_validate(e) for e in order.events],
        notifications=notifications,
        created_at=order.created_at,
        transfer=transfer_details() if awaiting_transfer else None,
        transfer_reported_at=order.transfer_reported_at,
        closing_message=order.closing_message,
        discount_cop=order.discount_cop,
    )


@router.get("/orders/track/{tracking_code}", response_model=OrderTrackOut)
async def track_order(tracking_code: str, session: AsyncSession = Depends(get_session)):
    order = await _by_tracking_code(session, tracking_code)
    return await _track_view(session, order)


@router.post("/orders/track/{tracking_code}/transfer-reported", response_model=OrderTrackOut)
async def transfer_reported(tracking_code: str, session: AsyncSession = Depends(get_session)):
    """The customer taps "Ya transferí": staff are told to check the account."""
    order = await _by_tracking_code(session, tracking_code)
    order = await report_transfer(session, order)
    await session.refresh(order, attribute_names=["events"])
    return await _track_view(session, order)


@router.get("/orders/me", response_model=list[OrderOut])
async def my_orders(
    claims: CurrentUser = Depends(get_current_claims),
    session: AsyncSession = Depends(get_session),
):
    result = await session.execute(
        select(Order).where(Order.customer_id == claims.id).order_by(Order.created_at.desc())
    )
    return [OrderOut.model_validate(o) for o in result.scalars().all()]


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: str,
    claims: CurrentUser = Depends(get_current_claims),
    session: AsyncSession = Depends(get_session),
):
    order = await _get_order_or_404(session, order_id)
    is_owner = claims.id == order.customer_id
    is_staff = claims.role in ("operator", "admin")
    if not (is_owner or is_staff):
        raise ApiError("forbidden", 403, "You cannot view this order.")
    return OrderOut.model_validate(order)
