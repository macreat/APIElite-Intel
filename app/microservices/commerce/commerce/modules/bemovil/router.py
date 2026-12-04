from fastapi import APIRouter, Depends, Header, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..auth.dependencies import CurrentUser, optional_claims
from ..orders.service import creation_status
from . import service

router = APIRouter(prefix="/bemovil", tags=["bemovil"])


class BemovilRequestIn(BaseModel):
    category_id: str = Field(max_length=40)
    product_id: str = Field(max_length=60)
    reference: str | None = Field(default=None, max_length=200)
    details: str | None = Field(default=None, max_length=500)
    amount_cop: int | None = None
    customer_name: str = Field(min_length=2, max_length=120)
    customer_phone: str = Field(max_length=20)
    payment_method: str
    deposit: bool = False


class BemovilRequestCreated(BaseModel):
    order_id: str
    status: str
    amount: int
    currency: str = "COP"
    tracking_code: str
    checkout_url: str | None = None


@router.get("/services")
async def list_services():
    """The Bemóvil services the store offers, with the steps to get each one."""
    return {"categories": service.catalog()}


@router.post("/requests", response_model=BemovilRequestCreated)
async def create_request(
    response: Response,
    body: BemovilRequestIn,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    claims: CurrentUser | None = Depends(optional_claims),
    session: AsyncSession = Depends(get_session),
):
    if not idempotency_key:
        raise ApiError("idempotency_key_required", 400, "Idempotency-Key header is required.")
    response.status_code = await creation_status(session, idempotency_key)
    order, checkout_url = await service.create_request(
        session,
        category_id=body.category_id,
        product_id=body.product_id,
        reference=body.reference,
        details=body.details,
        amount_cop=body.amount_cop,
        customer_name=body.customer_name,
        raw_phone=body.customer_phone,
        payment_method=body.payment_method,
        idempotency_key=idempotency_key,
        customer_id=claims.id if claims else None,
        deposit=body.deposit,
    )
    return BemovilRequestCreated(
        order_id=order.id,
        status=order.status,
        amount=order.amount_cop,
        tracking_code=order.tracking_code,
        checkout_url=checkout_url,
    )
