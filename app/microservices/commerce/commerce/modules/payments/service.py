"""Payment provider interface with a `sandbox` implementation for the MVP.

`sandbox_decide()` builds a webhook body and signs it exactly the way a real
provider would, then feeds it through `process_webhook()` -- the SAME
verification path used by the real `/payments/webhook` endpoint.
"""

import json
from abc import ABC, abstractmethod
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...bus import bus
from ...config import settings
from ...errors import ApiError
from ...security import sign_webhook_body, verify_webhook_signature
from ..orders.models import Order
from ..orders.service import get_order, transition
from ..site.service import qr_url
from .models import Payment, WebhookEvent

# A customer may tell the store again about the same transfer after this long.
TRANSFER_REPORT_COOLDOWN = timedelta(minutes=10)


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


async def start_payment(session: AsyncSession, order: Order) -> tuple[Order, str | None]:
    """Right after an order is created (AWAITING_PAYMENT), per payment method:

    - online: open a checkout; the provider webhook moves the order on.
    - transfer: wait; staff confirm the money in the console (`confirm_transfer`).
    - store and cod (cash on delivery): nothing to wait for, the order goes to the counter.
    """
    if order.payment_method == "online":
        _, checkout_url = await create_checkout(session, order.id)
        return order, checkout_url
    if order.payment_method == "transfer":
        # Published here, not on the AWAITING_PAYMENT transition: by now the service has saved
        # its details (plan, files, items), so the store's alert can say what was ordered.
        await bus.publish("order.awaiting_transfer", {"order_id": order.id})
        return order, None
    order = await transition(
        session, order, "PENDING_OPERATOR", actor_type="customer", source="checkout"
    )
    return order, None


def transfer_details() -> dict | None:
    if not settings.transfer_account:
        return None
    return {
        "account": settings.transfer_account,
        "bank": settings.transfer_bank,
        "holder": settings.transfer_holder,
        "expires_in_hours": settings.transfer_expiry_hours,
        "qr_url": qr_url(),
    }


async def report_transfer(session: AsyncSession, order: Order) -> Order:
    """The customer says the transfer was sent. Staff get a notification to verify it."""
    if order.payment_method != "transfer" or order.status != "AWAITING_PAYMENT":
        raise ApiError("not_awaiting_transfer", 409, "This order is not waiting for a transfer.")
    now = datetime.now(UTC)
    if order.transfer_reported_at and now - order.transfer_reported_at < TRANSFER_REPORT_COOLDOWN:
        return order  # already reported a moment ago: no duplicate alert
    order.transfer_reported_at = now
    session.add(order)
    await session.commit()
    await session.refresh(order)
    await bus.publish("payment.transfer_reported", {"order_id": order.id})
    return order


async def confirm_transfer(
    session: AsyncSession, order: Order, *, actor_type: str, actor_id: str
) -> Order:
    """Staff saw the money in the account: record the payment and release the order."""
    if order.payment_method != "transfer":
        raise ApiError("not_a_transfer", 409, "Only transfer orders are confirmed by staff.")
    if order.status != "AWAITING_PAYMENT":
        raise ApiError("invalid_transition", 409, "This order is not waiting for payment.")
    token = str(ULID())
    session.add(
        Payment(
            id=token,
            order_id=order.id,
            provider="transfer",
            status="approved",
            checkout_token=token,
        )
    )
    order.payment_confirmed_at = datetime.now(UTC)
    session.add(order)
    await session.commit()
    return await transition(
        session,
        order,
        "PENDING_OPERATOR",
        actor_type=actor_type,
        actor_id=actor_id,
        source="transfer_confirmed",
    )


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
