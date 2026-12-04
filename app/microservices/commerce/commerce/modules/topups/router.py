from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..auth.dependencies import CurrentUser, optional_claims
from ..orders.service import creation_status
from . import service
from .schemas import OperatorOut, PlanOut, TopupCreate, TopupCreated

router = APIRouter(prefix="/topups", tags=["topups"])


@router.get("/operators", response_model=list[OperatorOut])
async def list_operators(session: AsyncSession = Depends(get_session)):
    return await service.list_operators(session)


@router.get("/operators/{operator_id}/plans", response_model=list[PlanOut])
async def list_plans(operator_id: str, session: AsyncSession = Depends(get_session)):
    return await service.list_plans(session, operator_id)


@router.post("", response_model=TopupCreated)
async def create_topup(
    response: Response,
    body: TopupCreate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    claims: CurrentUser | None = Depends(optional_claims),
    session: AsyncSession = Depends(get_session),
):
    if not idempotency_key:
        raise ApiError("idempotency_key_required", 400, "Idempotency-Key header is required.")
    response.status_code = await creation_status(session, idempotency_key)
    order, checkout_url = await service.create_topup(
        session,
        operator_id=body.operator,
        raw_phone=body.phone,
        plan_id=body.plan_id,
        payment_method=body.payment_method,
        idempotency_key=idempotency_key,
        customer_name=body.customer_name,
        customer_id=claims.id if claims else None,
        deposit=body.deposit,
    )
    return TopupCreated(
        order_id=order.id,
        status=order.status,
        amount=order.amount_cop,
        tracking_code=order.tracking_code,
        checkout_url=checkout_url,
    )
