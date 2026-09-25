from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...errors import ApiError
from ...phone import normalize_phone
from ...security import (
    JWT_ALGORITHM,
    generate_otp_code,
    hash_password,
    hash_token,
    issue_access_token,
    verify_password,
)
from .models import OtpCode, User

OTP_TTL_MINUTES = 5
OTP_MAX_ATTEMPTS = 5


async def get_user_by_phone(session: AsyncSession, phone: str) -> User | None:
    result = await session.execute(select(User).where(User.phone == phone))
    return result.scalar_one_or_none()


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    result = await session.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()


async def get_user(session: AsyncSession, user_id: str) -> User | None:
    return await session.get(User, user_id)


async def get_or_create_customer(session: AsyncSession, phone: str) -> User:
    user = await get_user_by_phone(session, phone)
    if user is not None:
        return user
    user = User(id=str(uuid4()), role="customer", phone=phone, active=True)
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def create_staff(
    session: AsyncSession, *, email: str, password: str, role: str, name: str | None = None
) -> User:
    existing = await get_user_by_email(session, email)
    if existing is not None:
        return existing
    user = User(
        id=str(uuid4()),
        role=role,
        email=email,
        password_hash=hash_password(password),
        name=name,
        active=True,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def request_otp(session: AsyncSession, raw_phone: str) -> tuple[str, str]:
    phone = normalize_phone(raw_phone)
    code = generate_otp_code()
    expires_at = datetime.now(UTC) + timedelta(minutes=OTP_TTL_MINUTES)

    existing = await session.execute(select(OtpCode).where(OtpCode.phone == phone))
    row = existing.scalar_one_or_none()
    code_hash = hash_token(code)
    if row is None:
        session.add(OtpCode(phone=phone, code_hash=code_hash, expires_at=expires_at, attempts=0))
    else:
        row.code_hash = code_hash
        row.expires_at = expires_at
        row.attempts = 0
    await session.commit()
    return phone, code


async def verify_otp(session: AsyncSession, raw_phone: str, code: str) -> User:
    phone = normalize_phone(raw_phone)
    result = await session.execute(select(OtpCode).where(OtpCode.phone == phone))
    row = result.scalar_one_or_none()
    if row is None or row.attempts >= OTP_MAX_ATTEMPTS:
        raise ApiError("invalid_otp", 401, "Invalid or expired code.")
    if row.expires_at < datetime.now(UTC):
        raise ApiError("invalid_otp", 401, "Invalid or expired code.")
    if hash_token(code) != row.code_hash:
        row.attempts += 1
        await session.commit()
        raise ApiError("invalid_otp", 401, "Invalid or expired code.")

    await session.delete(row)
    await session.commit()
    return await get_or_create_customer(session, phone)


async def login_staff(session: AsyncSession, email: str, password: str) -> User:
    user = await get_user_by_email(session, email)
    if (
        user is None
        or user.password_hash is None
        or not verify_password(password, user.password_hash)
    ):
        raise ApiError("invalid_credentials", 401, "Invalid email or password.")
    if not user.active:
        raise ApiError("account_disabled", 401, "This account is disabled.")
    return user


def issue_access(user: User) -> str:
    return issue_access_token(user.id, user.role, {"type": "access"})


def issue_refresh(user: User) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": user.id,
        "role": user.role,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.refresh_token_days)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=JWT_ALGORITHM)
