"""Accounts: staff and customers, passwords, phone codes and refresh sessions.

Security choices (OWASP ASVS level 1-2):
- bcrypt for passwords; length 10..72 bytes and a deny list of common passwords;
- one generic error for every failed login (no account enumeration) and a constant-time
  path for unknown accounts;
- lockout after `login_max_failures` consecutive failures for `login_lockout_minutes`;
- short-lived JWT access tokens and opaque refresh tokens stored hashed, rotated on every
  use, with reuse detection that revokes the whole session family.
"""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...errors import ApiError
from ...phone import normalize_phone
from ...security import (
    generate_otp_code,
    hash_password,
    hash_token,
    issue_access_token,
    new_opaque_token,
    verify_password,
)
from .models import AuthSession, OtpCode, User

OTP_TTL_MINUTES = 5
OTP_MAX_ATTEMPTS = 5
PASSWORD_MIN_LENGTH = 10
PASSWORD_MAX_BYTES = 72  # bcrypt ignores everything after 72 bytes

# A bcrypt hash of a random string: verifying against it costs the same as a real account,
# so response time does not reveal whether an email or phone is registered.
_DUMMY_HASH = hash_password(new_opaque_token())

COMMON_PASSWORDS = {
    "1234567890",
    "12345678910",
    "0123456789",
    "contraseña",
    "contrasena",
    "contraseña1",
    "password123",
    "password1234",
    "qwertyuiop",
    "abcdefghij",
    "1111111111",
    "0000000000",
    "colombia123",
    "colombia2024",
    "colombia2025",
    "colombia2026",
    "elite12345",
    "eliteintel",
    "elite123456",
    "iloveyou123",
    "teamo123456",
    "123456789a",
    "a123456789",
}

INVALID_CREDENTIALS = ApiError(
    "invalid_credentials", 401, "Correo, celular o contraseña incorrectos."
)


async def get_user_by_phone(session: AsyncSession, phone: str) -> User | None:
    result = await session.execute(select(User).where(User.phone == phone))
    return result.scalar_one_or_none()


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    result = await session.execute(select(User).where(User.email == email.strip().lower()))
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
        email=email.strip().lower(),
        password_hash=hash_password(password),
        name=name,
        active=True,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


# ---------------------------------------------------------------- passwords


def check_password_policy(password: str, *, context: tuple[str | None, ...] = ()) -> None:
    if len(password) < PASSWORD_MIN_LENGTH:
        raise ApiError(
            "weak_password",
            422,
            f"La contraseña debe tener al menos {PASSWORD_MIN_LENGTH} caracteres.",
            "password",
        )
    if len(password.encode("utf-8")) > PASSWORD_MAX_BYTES:
        raise ApiError("weak_password", 422, "La contraseña es demasiado larga.", "password")
    lowered = password.lower()
    if lowered in COMMON_PASSWORDS or len(set(password)) < 4:
        raise ApiError("weak_password", 422, "Esa contraseña es muy común. Elige otra.", "password")
    for value in context:
        if value and len(value) >= 4 and value.lower() in lowered:
            raise ApiError(
                "weak_password",
                422,
                "La contraseña no puede contener tu nombre, correo o celular.",
                "password",
            )


# ---------------------------------------------------------------- registration and login


async def register_customer(
    session: AsyncSession,
    *,
    name: str,
    raw_phone: str,
    email: str,
    password: str,
    accepts_offers: bool,
    ip_hash: str | None = None,
) -> User:
    phone = normalize_phone(raw_phone)
    check_password_policy(password, context=(phone, email.split("@")[0], *name.split()))

    by_email = await get_user_by_email(session, email)
    by_phone = await get_user_by_phone(session, phone)
    if by_email is not None or (by_phone is not None and by_phone.password_hash is not None):
        raise ApiError(
            "account_exists",
            409,
            "Ya existe una cuenta con ese correo o celular. Inicia sesión.",
        )

    now = datetime.now(UTC)
    # A phone that only ever signed in with a code (no password) becomes a full account.
    user = by_phone or User(id=str(uuid4()), role="customer", phone=phone, active=True)
    user.name = name
    user.email = email
    user.password_hash = hash_password(password)
    user.accepts_offers = accepts_offers
    user.offers_consent_at = now if accepts_offers else None
    user.created_ip_hash = ip_hash
    user.last_login_at = now
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def _find_by_identifier(session: AsyncSession, identifier: str) -> User | None:
    if "@" in identifier:
        return await get_user_by_email(session, identifier)
    try:
        phone = normalize_phone(identifier)
    except ApiError:
        return None
    return await get_user_by_phone(session, phone)


async def login(session: AsyncSession, identifier: str, password: str) -> User:
    user = await _find_by_identifier(session, identifier) if identifier else None
    if user is None or user.password_hash is None:
        verify_password(password, _DUMMY_HASH)
        raise INVALID_CREDENTIALS

    now = datetime.now(UTC)
    if user.locked_until and user.locked_until > now:
        verify_password(password, _DUMMY_HASH)
        minutes = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise ApiError(
            "account_locked",
            423,
            f"Demasiados intentos fallidos. Intenta de nuevo en {minutes} minutos.",
        )

    if not verify_password(password, user.password_hash):
        user.failed_logins += 1
        if user.failed_logins >= settings.login_max_failures:
            user.locked_until = now + timedelta(minutes=settings.login_lockout_minutes)
            user.failed_logins = 0
        session.add(user)
        await session.commit()
        raise INVALID_CREDENTIALS

    if not user.active:
        raise ApiError("account_disabled", 401, "Esta cuenta está desactivada.")

    user.failed_logins = 0
    user.locked_until = None
    user.last_login_at = now
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def login_staff(session: AsyncSession, email: str, password: str) -> User:
    """Kept for callers that only accept staff; customers are refused."""
    user = await login(session, email, password)
    if user.role not in ("operator", "admin"):
        raise INVALID_CREDENTIALS
    return user


async def update_profile(
    session: AsyncSession,
    user: User,
    *,
    name: str | None,
    email: str | None,
    accepts_offers: bool | None,
) -> User:
    if email is not None and email.strip().lower() != (user.email or ""):
        other = await get_user_by_email(session, email)
        if other is not None and other.id != user.id:
            raise ApiError("account_exists", 409, "Ese correo ya está en uso.", "email")
        user.email = email.strip().lower()
    if name is not None:
        user.name = " ".join(name.split())
    if accepts_offers is not None and accepts_offers != user.accepts_offers:
        user.accepts_offers = accepts_offers
        user.offers_consent_at = datetime.now(UTC) if accepts_offers else None
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


async def change_password(session: AsyncSession, user: User, current: str, new: str) -> None:
    if user.password_hash is None or not verify_password(current, user.password_hash):
        raise ApiError("invalid_credentials", 401, "La contraseña actual no es correcta.")
    check_password_policy(new, context=(user.phone, (user.email or "").split("@")[0]))
    user.password_hash = hash_password(new)
    session.add(user)
    # A new password signs out every other device.
    await session.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()


# ---------------------------------------------------------------- phone codes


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
    user = await get_or_create_customer(session, phone)
    user.last_login_at = datetime.now(UTC)
    session.add(user)
    await session.commit()
    return user


# ---------------------------------------------------------------- tokens and sessions


def issue_access(user: User) -> str:
    return issue_access_token(user.id, user.role, {"type": "access"})


async def open_session(
    session: AsyncSession, user: User, *, user_agent: str | None, family_id: str | None = None
) -> str:
    token = new_opaque_token(32)
    session.add(
        AuthSession(
            id=str(uuid4()),
            user_id=user.id,
            family_id=family_id or str(uuid4()),
            token_hash=hash_token(token),
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days),
            user_agent=(user_agent or "")[:200] or None,
        )
    )
    await session.commit()
    return token


async def rotate_session(
    session: AsyncSession, refresh_token: str, *, user_agent: str | None
) -> tuple[User, str]:
    result = await session.execute(
        select(AuthSession).where(AuthSession.token_hash == hash_token(refresh_token))
    )
    current = result.scalar_one_or_none()
    now = datetime.now(UTC)
    if current is None:
        raise ApiError("unauthorized", 401, "Invalid refresh token.")
    if current.rotated_at is not None or current.revoked_at is not None:
        # A rotated token came back: someone holds a copy. End every session of the family.
        await session.execute(
            update(AuthSession)
            .where(AuthSession.family_id == current.family_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await session.commit()
        raise ApiError("unauthorized", 401, "Invalid refresh token.")
    if current.expires_at < now:
        raise ApiError("unauthorized", 401, "Refresh token expired.")
    user = await get_user(session, current.user_id)
    if user is None or not user.active:
        raise ApiError("unauthorized", 401, "User not found.")
    current.rotated_at = now
    session.add(current)
    await session.commit()
    token = await open_session(session, user, user_agent=user_agent, family_id=current.family_id)
    return user, token


async def close_session(session: AsyncSession, refresh_token: str) -> None:
    result = await session.execute(
        select(AuthSession).where(AuthSession.token_hash == hash_token(refresh_token))
    )
    current = result.scalar_one_or_none()
    if current is None:
        return
    await session.execute(
        update(AuthSession)
        .where(AuthSession.family_id == current.family_id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await session.commit()


async def search_customers(session: AsyncSession, q: str | None) -> list[User]:
    query = select(User).where(User.role == "customer")
    if q:
        like = f"%{q.strip().lower()}%"
        query = query.where(
            or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like))
        )
    result = await session.execute(query.order_by(User.created_at.desc()).limit(500))
    return list(result.scalars().all())
