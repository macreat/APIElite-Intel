"""Bemóvil services: the catalog (from data/seed_bemovil.json) and the orders customers place.

Bemóvil has no public API, so the catalog is curated from its backoffice and every order is
completed by an operator, exactly like a top-up.
"""

import json
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...errors import ApiError
from ...phone import normalize_phone
from ..agent import payloads as agent_payloads
from ..orders.models import Order
from ..orders.service import create_order, find_by_idempotency_key
from ..payments.service import start_payment
from .models import BemovilRequest

MIN_AMOUNT_COP = 1_000
MAX_AMOUNT_COP = 5_000_000
ONLINE_MODES = ("fixed", "customer", "quote")


@lru_cache(maxsize=1)
def _load(path: str) -> dict:
    p = Path(path)
    if not p.exists():
        return {"categories": []}
    with p.open(encoding="utf-8") as f:
        return json.load(f)


def catalog() -> list[dict]:
    return _load(settings.seed_bemovil_file).get("categories", [])


def find(category_id: str, product_id: str) -> tuple[dict, dict]:
    category = next((c for c in catalog() if c["id"] == category_id), None)
    if category is None or category.get("mode") not in ONLINE_MODES:
        raise ApiError("not_found", 404, "Service not available online.", "category_id")
    product = next((p for p in category.get("products", []) if p["id"] == product_id), None)
    if product is None:
        raise ApiError("not_found", 404, "Product not found in this service.", "product_id")
    return category, product


async def create_request(
    session: AsyncSession,
    *,
    category_id: str,
    product_id: str,
    reference: str | None,
    details: str | None,
    amount_cop: int | None,
    customer_name: str,
    raw_phone: str,
    payment_method: str,
    idempotency_key: str,
    customer_id: str | None = None,
    deposit: bool = False,
) -> tuple[Order, str | None]:
    existing = await find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing, None

    category, product = find(category_id, product_id)
    mode = category["mode"]
    reference = (reference or "").strip() or None
    if reference is None and not category.get("reference_optional"):
        raise ApiError(
            "reference_required", 422, f"{category['reference_label']} is required.", "reference"
        )

    if mode == "fixed":
        amount = int(product["price_cop"])
    elif mode == "customer":
        if amount_cop is None or not MIN_AMOUNT_COP <= amount_cop <= MAX_AMOUNT_COP:
            raise ApiError(
                "invalid_amount",
                422,
                f"Write an amount between {MIN_AMOUNT_COP} and {MAX_AMOUNT_COP} COP.",
                "amount_cop",
            )
        amount = amount_cop
    else:  # quote: the store confirms the price over WhatsApp, so it cannot be prepaid
        amount = 0

    phone = normalize_phone(raw_phone, "customer_phone")
    order = await create_order(
        session,
        service="bemovil",
        amount_cop=amount,
        payment_method=payment_method,
        idempotency_key=idempotency_key,
        customer_id=customer_id,
        customer_name=" ".join(customer_name.split()),
        customer_phone=phone,
        deposit=deposit,
    )
    session.add(
        BemovilRequest(
            order_id=order.id,
            category_id=category["id"],
            category_name=category["name"],
            product_id=product["id"],
            product_name=product["name"],
            reference=reference,
            details=(details or "").strip() or None,
            price_mode=mode,
        )
    )
    await session.commit()
    return await start_payment(session, order)


async def dispatch_payload(session: AsyncSession, order: Order) -> dict:
    result = await session.execute(
        select(BemovilRequest).where(BemovilRequest.order_id == order.id)
    )
    detail = result.scalar_one_or_none()
    if detail is None:
        return {}
    return {
        "category_id": detail.category_id,
        "category_name": detail.category_name,
        "product_id": detail.product_id,
        "product_name": detail.product_name,
        "reference": detail.reference,
        "details": detail.details,
        "price_mode": detail.price_mode,
        "amount_cop": order.amount_cop,
        "customer_phone": order.customer_phone,
    }


def wire() -> None:
    agent_payloads.register("bemovil", dispatch_payload)
