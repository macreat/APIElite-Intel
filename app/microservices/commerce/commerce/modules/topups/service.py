from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...errors import ApiError
from ...phone import normalize_phone
from ..agent import payloads as agent_payloads
from ..orders.models import Order
from ..orders.service import create_order, find_by_idempotency_key, transition
from ..payments.service import create_checkout
from .models import Operator, Plan, TopupDetail


async def list_operators(session: AsyncSession) -> list[Operator]:
    result = await session.execute(
        select(Operator).where(Operator.active.is_(True)).order_by(Operator.name.asc())
    )
    return list(result.scalars().all())


async def list_plans(session: AsyncSession, operator_id: str) -> list[Plan]:
    result = await session.execute(
        select(Plan)
        .where(Plan.operator_id == operator_id, Plan.active.is_(True))
        .order_by(Plan.amount_cop.asc())
    )
    return list(result.scalars().all())


async def create_topup(
    session: AsyncSession,
    *,
    operator_id: str,
    raw_phone: str,
    plan_id: str,
    payment_method: str,
    idempotency_key: str,
    customer_name: str | None,
    customer_id: str | None = None,
) -> tuple[Order, str | None]:
    existing = await find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing, None

    operator = await session.get(Operator, operator_id)
    if operator is None or not operator.active:
        raise ApiError("not_found", 404, "Operator not found.", "operator")

    plan = await session.get(Plan, plan_id)
    if plan is None or not plan.active or plan.operator_id != operator_id:
        raise ApiError("not_found", 404, "Plan not found for this operator.", "plan_id")

    phone = normalize_phone(raw_phone)

    order = await create_order(
        session,
        service="topup",
        amount_cop=plan.amount_cop,
        payment_method=payment_method,
        idempotency_key=idempotency_key,
        customer_id=customer_id,
        customer_name=customer_name,
        customer_phone=phone,
    )

    session.add(
        TopupDetail(order_id=order.id, operator_id=operator_id, plan_id=plan_id, phone=phone)
    )
    await session.commit()

    checkout_url = None
    if payment_method == "online":
        _, checkout_url = await create_checkout(session, order.id)
    else:
        order = await transition(
            session, order, "PENDING_OPERATOR", actor_type="customer", source="checkout"
        )

    return order, checkout_url


async def dispatch_payload(session: AsyncSession, order: Order) -> dict:
    result = await session.execute(select(TopupDetail).where(TopupDetail.order_id == order.id))
    detail = result.scalar_one_or_none()
    if detail is None:
        return {}
    operator = await session.get(Operator, detail.operator_id)
    plan = await session.get(Plan, detail.plan_id)
    return {
        "operator": detail.operator_id,
        "operator_name": operator.name if operator else detail.operator_id,
        "phone": detail.phone,
        "plan_id": detail.plan_id,
        "plan_name": plan.name if plan else detail.plan_id,
        "amount_cop": order.amount_cop,
    }


def wire() -> None:
    agent_payloads.register("topup", dispatch_payload)
