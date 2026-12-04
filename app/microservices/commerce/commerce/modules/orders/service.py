"""The order state machine. `transition()` is the ONLY writer of `orders.status`."""

import statistics
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...bus import bus
from ...config import settings
from ...errors import ApiError
from ...security import generate_pickup_code, generate_tracking_code
from . import hooks
from .models import Order, OrderEvent

CLOSED_STATUSES = {"COMPLETED", "DELIVERED", "FAILED", "CANCELLED", "REFUNDED"}

# Transition table: from_status -> set of allowed to_status.
TRANSITIONS: dict[str, set[str]] = {
    "CREATED": {"AWAITING_PAYMENT"},
    "AWAITING_PAYMENT": {"PENDING_OPERATOR", "CANCELLED"},
    "PENDING_OPERATOR": {"IN_PROGRESS"},
    "IN_PROGRESS": {"COMPLETED", "READY_FOR_PICKUP", "FAILED"},
    "READY_FOR_PICKUP": {"DELIVERED"},
    "FAILED": {"REFUNDED"},
    "COMPLETED": set(),
    "CANCELLED": set(),
    "DELIVERED": set(),
    "REFUNDED": set(),
}

# Terminal statuses reachable only by specific services.
SERVICE_ONLY_TERMINALS: dict[str, set[str]] = {
    "COMPLETED": {"topup", "bemovil"},
    "READY_FOR_PICKUP": {"print", "catalog"},
}

ACTOR_TYPES = {"customer", "operator", "admin", "agent", "system", "payment"}


def new_order_id() -> str:
    return f"ord_{ULID()}"


async def find_by_idempotency_key(session: AsyncSession, idempotency_key: str) -> Order | None:
    result = await session.execute(select(Order).where(Order.idempotency_key == idempotency_key))
    return result.scalar_one_or_none()


PAYMENT_METHODS = ("online", "store", "transfer", "cod")


def requires_prepayment(amount_cop: int | None) -> bool:
    """Orders from the threshold up are paid (in full or a deposit) before being prepared."""
    return amount_cop is not None and amount_cop >= settings.prepay_threshold_cop


def deposit_for(amount_cop: int) -> int:
    """The deposit, rounded up to the next 100 pesos so it is easy to transfer."""
    raw = amount_cop * settings.deposit_percent / 100
    return min(amount_cop, int(-(-raw // 100) * 100))


def ensure_payment_method_available(
    payment_method: str, amount_cop: int | None = None, deposit: bool = False
) -> None:
    """Reject unknown methods, online payment without a real gateway, transfers without a
    configured account, and prepaid methods on orders whose price is still to be quoted."""
    if payment_method not in PAYMENT_METHODS:
        raise ApiError(
            "invalid_payment_method", 422, "Use online, store, transfer or cod.", "payment_method"
        )
    if payment_method == "online" and not settings.online_payments_enabled:
        raise ApiError(
            "online_payments_disabled",
            422,
            "Online payment is not available yet. Pay in the store.",
            "payment_method",
        )
    if payment_method == "transfer" and not settings.transfer_account:
        raise ApiError(
            "transfer_unavailable",
            422,
            "Bank transfer is not available yet. Pay in the store.",
            "payment_method",
        )
    if requires_prepayment(amount_cop) and payment_method in ("store", "cod"):
        raise ApiError(
            "prepayment_required",
            422,
            "Orders from this amount are paid by transfer or QR first, in full or with a deposit.",
            "payment_method",
        )
    if deposit and (payment_method != "transfer" or not requires_prepayment(amount_cop)):
        raise ApiError(
            "deposit_not_allowed",
            422,
            "A deposit applies to transfers from the prepayment threshold.",
            "deposit",
        )
    if payment_method in ("online", "transfer") and amount_cop is not None and amount_cop <= 0:
        raise ApiError(
            "amount_required",
            422,
            "This order has no price yet; pay in the store or on delivery.",
            "payment_method",
        )


async def creation_status(session: AsyncSession, idempotency_key: str) -> int:
    """201 for a new order, 200 when the key replays an existing one (RNF-07)."""
    return 200 if await find_by_idempotency_key(session, idempotency_key) else 201


async def get_order(session: AsyncSession, order_id: str) -> Order | None:
    return await session.get(Order, order_id)


async def _unique_tracking_code(session: AsyncSession) -> str:
    for _ in range(20):
        code = generate_tracking_code()
        existing = await session.execute(select(Order).where(Order.tracking_code == code))
        if existing.scalar_one_or_none() is None:
            return code
    raise RuntimeError("could not generate a unique tracking code")


async def create_order(
    session: AsyncSession,
    *,
    service: str,
    amount_cop: int,
    payment_method: str,
    idempotency_key: str,
    customer_id: str | None = None,
    customer_name: str | None = None,
    customer_phone: str | None = None,
    with_pickup_code: bool = False,
    deposit: bool = False,
    bonus_code: str | None = None,
) -> Order:
    """Create a CREATED order and immediately move it to AWAITING_PAYMENT.

    A welcome bonus (typed code, or the signed-in customer's own) lowers `amount_cop` before
    anything else looks at it, and is consumed in the same transaction as the order.
    Caller is responsible for the idempotency lookup before calling this.
    """
    from ..bonus import service as bonus_service

    bonus = await bonus_service.resolve(
        session, service=service, code=bonus_code, customer_id=customer_id
    )
    discount = bonus_service.discount_for(amount_cop, bonus.percent) if bonus else 0
    if bonus is not None and discount == 0:
        bonus = None  # nothing to discount yet (price to be quoted): keep the bonus for later
    amount_cop -= discount
    ensure_payment_method_available(payment_method, amount_cop, deposit)
    order = Order(
        id=new_order_id(),
        service=service,
        status="CREATED",
        amount_cop=amount_cop,
        payment_method=payment_method,
        idempotency_key=idempotency_key,
        tracking_code=await _unique_tracking_code(session),
        pickup_code=generate_pickup_code() if with_pickup_code else None,
        customer_id=customer_id,
        customer_name=customer_name,
        customer_phone=customer_phone,
        deposit_cop=deposit_for(amount_cop) if deposit else None,
        discount_cop=discount or None,
        bonus_code=bonus.code if bonus else None,
    )
    session.add(order)
    await session.flush()
    if bonus is not None:
        await bonus_service.redeem(session, bonus, order.id)

    session.add(
        OrderEvent(
            order_id=order.id,
            from_status=None,
            to_status="CREATED",
            actor_type="system",
            actor_id=None,
            source="create",
            reason=None,
        )
    )
    await session.commit()
    await session.refresh(order)

    await bus.publish("order.created", {"order": order})

    # Immediately move to AWAITING_PAYMENT; every order passes through it.
    await transition(session, order, "AWAITING_PAYMENT", actor_type="system", source="create")
    return order


async def transition(
    session: AsyncSession,
    order: Order,
    to_status: str,
    *,
    actor_type: str,
    actor_id: str | None = None,
    source: str | None = None,
    reason: str | None = None,
    pickup_code: str | None = None,
) -> Order:
    if actor_type not in ACTOR_TYPES:
        raise ValueError(f"unknown actor_type {actor_type!r}")

    from_status = order.status
    allowed = TRANSITIONS.get(from_status, set())
    if to_status not in allowed:
        raise ApiError(
            "invalid_transition",
            409,
            f"Cannot move order from {from_status} to {to_status}.",
        )

    allowed_services = SERVICE_ONLY_TERMINALS.get(to_status)
    if allowed_services is not None and order.service not in allowed_services:
        raise ApiError(
            "invalid_transition",
            409,
            f"{to_status} is not reachable by service {order.service}.",
        )

    if to_status == "FAILED" and not reason:
        raise ApiError("reason_required", 422, "A reason is required to fail an order.", "reason")

    if to_status == "DELIVERED" and order.pickup_code is not None:
        if pickup_code != order.pickup_code:
            raise ApiError(
                "pickup_code_mismatch", 422, "The pickup code does not match.", "pickup_code"
            )

    await hooks.run_hooks(to_status, session, order)

    order.status = to_status
    order.updated_at = datetime.now(UTC)
    if to_status == "IN_PROGRESS" and actor_type == "agent":
        order.acked_at = datetime.now(UTC)

    session.add(
        OrderEvent(
            order_id=order.id,
            from_status=from_status,
            to_status=to_status,
            actor_type=actor_type,
            actor_id=actor_id,
            source=source,
            reason=reason,
        )
    )
    await session.commit()
    await session.refresh(order)

    await bus.publish(
        "order.status_changed",
        {
            "order": order,
            "from_status": from_status,
            "to_status": to_status,
            "actor_type": actor_type,
            "actor_id": actor_id,
            "reason": reason,
        },
    )
    return order


async def mark_dispatched(session: AsyncSession, order: Order) -> None:
    order.dispatched_at = datetime.now(UTC)
    session.add(order)
    await session.commit()


def mask_phone(phone: str | None) -> str | None:
    if not phone:
        return None
    tail = phone[-4:] if len(phone) >= 4 else phone
    return "*" * max(len(phone) - len(tail), 0) + tail


async def expire_stale_payments(
    session: AsyncSession, minutes: int, transfer_hours: int | None = None
) -> int:
    """Cancel unpaid orders: online checkouts after `minutes`, bank transfers nobody confirmed
    after `transfer_hours` (a transfer takes longer and is checked by hand)."""
    now = datetime.now(UTC)
    online_cutoff = now - timedelta(minutes=minutes)
    transfer_cutoff = now - timedelta(
        hours=transfer_hours if transfer_hours is not None else settings.transfer_expiry_hours
    )
    result = await session.execute(
        select(Order).where(
            Order.status == "AWAITING_PAYMENT",
            or_(
                (Order.payment_method == "online") & (Order.created_at < online_cutoff),
                (Order.payment_method == "transfer") & (Order.created_at < transfer_cutoff),
            ),
        )
    )
    orders = result.scalars().all()
    count = 0
    for order in orders:
        await transition(
            session,
            order,
            "CANCELLED",
            actor_type="system",
            source="payment_expiry_sweep",
            reason="payment expired",
        )
        count += 1
    return count


def store_today() -> date:
    return datetime.now(ZoneInfo(settings.store_timezone)).date()


async def daily_report(session: AsyncSession, report_date: date) -> dict:
    # A business day runs midnight to midnight in the store's timezone: in Colombia,
    # an 8 p.m. sale is already the next day in UTC and must still count today.
    store_tz = ZoneInfo(settings.store_timezone)
    day_start = datetime.combine(report_date, time.min, tzinfo=store_tz)
    day_end = datetime.combine(report_date, time.max, tzinfo=store_tz)

    result = await session.execute(
        select(Order).where(Order.created_at >= day_start, Order.created_at <= day_end)
    )
    orders = result.scalars().all()

    sales_by_service: dict[str, int] = {}
    failed: list[dict] = []
    durations_minutes: list[float] = []

    for order in orders:
        if order.status in ("COMPLETED", "DELIVERED"):
            sales_by_service[order.service] = (
                sales_by_service.get(order.service, 0) + order.amount_cop
            )

        events = sorted(order.events, key=lambda e: e.at)
        started_at = next((e.at for e in events if e.to_status == "PENDING_OPERATOR"), None)
        closed_event = next((e for e in reversed(events) if e.to_status in CLOSED_STATUSES), None)

        if closed_event is not None and closed_event.to_status == "FAILED":
            failed.append(
                {"order_id": order.id, "service": order.service, "reason": closed_event.reason}
            )

        if started_at is not None and closed_event is not None:
            delta = (closed_event.at - started_at).total_seconds() / 60
            durations_minutes.append(delta)

    return {
        "date": report_date.isoformat(),
        "sales_by_service": sales_by_service,
        "failed_orders": failed,
        "failed_count": len(failed),
        "median_minutes_to_close": statistics.median(durations_minutes)
        if durations_minutes
        else None,
    }
