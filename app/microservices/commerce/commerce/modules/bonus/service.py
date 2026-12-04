"""Welcome bonus: a single-use discount for registered customers.

Issued when someone creates an account (and lazily for accounts made before the bonus
existed). It applies to printing and stationery orders, by code or automatically for its
owner, and is consumed inside the same transaction that creates the order, so it can never
be used twice. An order that is cancelled or refunded gives the bonus back.
"""

import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...bus import bus
from ...config import settings
from ...db import AsyncSessionLocal
from ...errors import ApiError
from ..auth.models import User
from .models import Bonus
from .schemas import BonusOut

WELCOME = "welcome"
# No 0/O, 1/I/L: the code is read aloud at the counter and typed on a phone.
_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
_RELEASING_STATUSES = {"CANCELLED", "REFUNDED"}


def _new_code() -> str:
    return "ELITE-" + "".join(secrets.choice(_ALPHABET) for _ in range(6))


def normalize_code(code: str) -> str:
    return code.strip().upper().replace(" ", "")


def services_of(bonus: Bonus) -> list[str]:
    return [s for s in bonus.services.split(",") if s]


def discount_for(amount_cop: int, percent: int) -> int:
    """The discount rounded down to whole hundreds of pesos, never more than the amount."""
    if amount_cop <= 0 or percent <= 0:
        return 0
    return min(amount_cop, amount_cop * percent // 100 // 100 * 100)


def status_of(bonus: Bonus, now: datetime | None = None) -> str:
    if bonus.redeemed_order_id:
        return "used"
    now = now or datetime.now(UTC)
    expires = bonus.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    return "expired" if expires <= now else "active"


def to_out(bonus: Bonus) -> BonusOut:
    return BonusOut(
        code=bonus.code,
        percent=bonus.percent,
        services=services_of(bonus),
        expires_at=bonus.expires_at,
        status=status_of(bonus),
    )


def _eligible(user: User) -> bool:
    """A real account: a customer who signed up with a password (not a code-only guest)."""
    return user.role == "customer" and user.password_hash is not None and user.active


async def get_welcome(session: AsyncSession, user_id: str) -> Bonus | None:
    result = await session.execute(
        select(Bonus).where(Bonus.user_id == user_id, Bonus.kind == WELCOME)
    )
    return result.scalar_one_or_none()


async def ensure_welcome(session: AsyncSession, user: User) -> tuple[Bonus | None, bool]:
    """The user's welcome bonus, issuing it if they qualify and have none.
    Returns (bonus, created)."""
    existing = await get_welcome(session, user.id)
    if existing is not None or not _eligible(user):
        return existing, False
    for _ in range(10):
        code = _new_code()
        taken = await session.execute(select(Bonus.id).where(Bonus.code == code))
        if taken.scalar_one_or_none() is None:
            break
    else:  # pragma: no cover - 31^6 codes
        raise RuntimeError("could not generate a unique bonus code")
    bonus = Bonus(
        id=f"bon_{ULID()}",
        code=code,
        kind=WELCOME,
        user_id=user.id,
        percent=settings.welcome_bonus_percent,
        services=",".join(settings.welcome_bonus_services),
        expires_at=datetime.now(UTC) + timedelta(days=settings.welcome_bonus_days),
    )
    session.add(bonus)
    await session.commit()
    await session.refresh(bonus)
    return bonus, True


async def welcome_new_customer(session: AsyncSession, user: User) -> Bonus | None:
    """Right after registration: issue the bonus and queue the welcome email."""
    bonus, created = await ensure_welcome(session, user)
    if bonus is not None and created and user.email:
        from ..notify.emails import welcome_email
        from ..notify.service import enqueue

        subject, html = welcome_email(
            name=user.name or "",
            code=bonus.code,
            percent=bonus.percent,
            expires_at=bonus.expires_at,
            accepts_offers=user.accepts_offers,
        )
        await enqueue(
            session,
            channel="email",
            recipient=user.email,
            subject=subject,
            body=html,
            kind="customer.welcome",
        )
    return bonus


async def resolve(
    session: AsyncSession, *, service: str, code: str | None, customer_id: str | None
) -> Bonus | None:
    """The bonus to apply to a new order, or None.

    A code the customer typed must be valid (a clear error otherwise). Without a code, a
    signed-in customer's own active welcome bonus applies by itself.
    """
    if code:
        result = await session.execute(select(Bonus).where(Bonus.code == normalize_code(code)))
        bonus = result.scalar_one_or_none()
        if bonus is None:
            raise ApiError(
                "bonus_not_found", 422, "Ese código de bonificación no existe.", "bonus_code"
            )
        state = status_of(bonus)
        if state == "used":
            raise ApiError("bonus_used", 422, "Ese código ya se usó.", "bonus_code")
        if state == "expired":
            raise ApiError("bonus_expired", 422, "Ese código ya venció.", "bonus_code")
        if service not in services_of(bonus):
            raise ApiError(
                "bonus_not_applicable",
                422,
                "La bonificación aplica para impresiones y papelería.",
                "bonus_code",
            )
        return bonus
    if customer_id is None or service not in settings.welcome_bonus_services:
        return None
    user = await session.get(User, customer_id)
    if user is None:
        return None
    bonus, _ = await ensure_welcome(session, user)
    if bonus is None or status_of(bonus) != "active" or service not in services_of(bonus):
        return None
    return bonus


async def redeem(session: AsyncSession, bonus: Bonus, order_id: str) -> None:
    """Mark the bonus used by this order, in the caller's transaction. A conditional update,
    so two orders racing for the same code cannot both get it."""
    result = await session.execute(
        update(Bonus)
        .where(Bonus.id == bonus.id, Bonus.redeemed_order_id.is_(None))
        .values(redeemed_order_id=order_id, redeemed_at=datetime.now(UTC))
    )
    if result.rowcount != 1:
        raise ApiError("bonus_used", 422, "Ese código ya se usó.", "bonus_code")


async def check(session: AsyncSession, code: str, service: str | None) -> BonusOut:
    """For the order forms: is this code usable, and for how much?"""
    bonus = await resolve(session, service=service or "print", code=code, customer_id=None)
    assert bonus is not None
    return to_out(bonus)


async def _on_status_changed(payload: dict) -> None:
    """A cancelled or refunded order gives its bonus back, so the customer can use it again."""
    if payload.get("to_status") not in _RELEASING_STATUSES:
        return
    order_id = payload["order"].id
    async with AsyncSessionLocal() as session:
        await session.execute(
            update(Bonus)
            .where(Bonus.redeemed_order_id == order_id)
            .values(redeemed_order_id=None, redeemed_at=None)
        )
        await session.commit()


def wire() -> None:
    bus.subscribe("order.status_changed", _on_status_changed)
