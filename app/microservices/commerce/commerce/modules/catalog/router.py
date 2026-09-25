from fastapi import APIRouter, Depends, Header, Query, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..auth.dependencies import CurrentUser, get_current_claims
from ..orders.service import creation_status
from . import service
from .schemas import (
    CartCheckoutRequest,
    CartCheckoutResponse,
    CategoryOut,
    ProductOut,
    ProductPage,
)

router = APIRouter(tags=["catalog"])


async def _optional_claims(
    authorization: str | None = Header(default=None),
) -> CurrentUser | None:
    if not authorization:
        return None
    try:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            return None
        return await get_current_claims(
            HTTPAuthorizationCredentials(scheme=scheme, credentials=token)
        )
    except ApiError:
        return None


@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(session: AsyncSession = Depends(get_session)):
    return await service.list_categories(session)


@router.get("/products", response_model=ProductPage)
async def list_products(
    q: str | None = Query(None),
    category: str | None = Query(None),
    in_stock: bool | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int | None = Query(None, ge=1),
    session: AsyncSession = Depends(get_session),
):
    items, total = await service.list_products(
        session, q=q, category=category, in_stock=in_stock, page=page, page_size=page_size
    )
    size = min(page_size or service.PAGE_SIZE_DEFAULT, service.PAGE_SIZE_MAX)
    return ProductPage(
        items=[ProductOut.model_validate(p) for p in items],
        total=total,
        page=page,
        page_size=size,
    )


@router.get("/products/{product_id}", response_model=ProductOut)
async def get_product(product_id: int, session: AsyncSession = Depends(get_session)):
    product = await service.get_product(session, product_id)
    return ProductOut.model_validate(product)


@router.post("/cart/checkout", response_model=CartCheckoutResponse)
async def checkout(
    response: Response,
    body: CartCheckoutRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    claims: CurrentUser | None = Depends(_optional_claims),
    session: AsyncSession = Depends(get_session),
):
    if not idempotency_key:
        raise ApiError("idempotency_key_required", 400, "Idempotency-Key header is required.")
    response.status_code = await creation_status(session, idempotency_key)
    order, checkout_url = await service.checkout(
        session,
        items=body.items,
        payment_method=body.payment_method,
        customer_name=body.customer_name,
        customer_phone=body.customer_phone,
        idempotency_key=idempotency_key,
        customer_id=claims.id if claims else None,
    )
    return CartCheckoutResponse(
        order_id=order.id,
        status=order.status,
        amount=order.amount_cop,
        tracking_code=order.tracking_code,
        pickup_code=order.pickup_code,
        checkout_url=checkout_url,
    )
