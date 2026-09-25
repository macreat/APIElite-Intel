"""Payment provider interface with a `sandbox` implementation for the MVP.

`sandbox_decide()` builds a webhook body and signs it exactly the way a real
provider would, then feeds it through `process_webhook()` -- the SAME
verification path used by the real `/payments/webhook` endpoint.
"""

import json
from abc import ABC, abstractmethod
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...bus import bus
from ...config import settings
from ...errors import ApiError
from ...security import sign_webhook_body, verify_webhook_signature
from ..orders.service import get_order
from .models import Payment, WebhookEvent


class PaymentProvider(ABC):
    @abstractmethod
    def checkout_url(self, token: str) -> str: ...


class SandboxProvider(PaymentProvider):
    def checkout_url(self, token: str) -> str:
        return f"{settings.public_base_url}/pago/{token}"


PROVIDER: PaymentProvider = SandboxProvider()


async def create_checkout(session: AsyncSession, order_id: str) -> tuple[Payment, str]:
    token = str(ULID())
    payment = Payment(id=token, order_id=order_id, provider="sandbox", checkout_token=token)
    session.add(payment)
    await session.commit()
    await session.refresh(payment)
    return payment, PROVIDER.checkout_url(token)


async def get_payment_by_token(session: AsyncSession, token: str) -> Payment | None:
    result = await session.execute(select(Payment).where(Payment.checkout_token == token))
    return result.scalar_one_or_none()


async def get_summary(session: AsyncSession, token: str) -> dict:
    payment = await get_payment_by_token(session, token)
    if payment is None:
        raise ApiError("not_found", 404, "Checkout not found.")
    order = await get_order(session, payment.order_id)
    if order is None:
        raise ApiError("not_found", 404, "Order not found.")
    return {
        "token": token,
        "order_id": order.id,
        "amount_cop": order.amount_cop,
        "status": payment.status,
        "service": order.service,
    }


async def sandbox_decide(session: AsyncSession, token: str, decision: str) -> dict:
    payment = await get_payment_by_token(session, token)
    if payment is None:
        raise ApiError("not_found", 404, "Checkout not found.")
    event_type = "payment.approved" if decision == "approve" else "payment.declined"
    body = {
        "event_id": str(uuid4()),
        "type": event_type,
        "payment_id": payment.checkout_token,
    }
    raw = json.dumps(body).encode("utf-8")
    signature = f"sha256={sign_webhook_body(raw)}"
    return await process_webhook(session, raw, signature)


async def process_webhook(
    session: AsyncSession, raw_body: bytes, signature_header: str | None
) -> dict:
    if not verify_webhook_signature(raw_body, signature_header):
        raise ApiError("invalid_signature", 401, "Invalid webhook signature.")

    body = json.loads(raw_body)
    event_id = body["event_id"]
    event_type = body["type"]
    payment_id = body["payment_id"]

    existing = await session.get(WebhookEvent, event_id)
    if existing is not None:
        return {"status": "ignored"}

    session.add(WebhookEvent(provider_event_id=event_id))
    await session.commit()

    payment = await get_payment_by_token(session, payment_id)
    if payment is None:
        return {"status": "unknown_payment"}

    if event_type == "payment.approved":
        payment.status = "approved"
        session.add(payment)
        await session.commit()
        await bus.publish("payment.approved", {"order_id": payment.order_id})
    elif event_type == "payment.declined":
        payment.status = "declined"
        session.add(payment)
        await session.commit()
        await bus.publish("payment.declined", {"order_id": payment.order_id})

    return {"status": "processed"}
