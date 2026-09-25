"""bcrypt password hashing, JWT issuing/verification, HMAC signed URLs and token hashing."""

import hashlib
import hmac
import secrets
import time
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import bcrypt
import jwt

from .config import settings

JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def hash_token(token: str) -> str:
    """Deterministic hash for device/refresh tokens (not a password, no salt needed)."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def issue_access_token(user_id: str, role: str, extra: dict[str, Any] | None = None) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": user_id,
        "role": role,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_minutes)).timestamp()),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.jwt_secret, algorithm=JWT_ALGORITHM)


# Clocks step (NTP corrections, WSL2 resyncs), so a token issued a moment ago can
# carry an `iat` slightly in the "future" and be rejected as not yet valid.
JWT_LEEWAY = timedelta(seconds=30)


def decode_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, settings.jwt_secret, algorithms=[JWT_ALGORITHM], leeway=JWT_LEEWAY)


def sign_path(path: str, expires_in_s: int) -> tuple[str, int]:
    """HMAC-SHA256 over 'path|exp' with SIGNING_SECRET. Returns (signature_hex, exp_epoch)."""
    exp = int(time.time()) + expires_in_s
    sig = _sign(path, exp, settings.signing_secret)
    return sig, exp


def _sign(path: str, exp: int, secret: str) -> str:
    message = f"{path}|{exp}".encode()
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_signed_path(path: str, exp: int, signature: str) -> bool:
    if int(time.time()) > exp:
        return False
    expected = _sign(path, exp, settings.signing_secret)
    return hmac.compare_digest(expected, signature)


def sign_webhook_body(body: bytes, secret: str | None = None) -> str:
    key = (secret or settings.webhook_secret).encode("utf-8")
    return hmac.new(key, body, hashlib.sha256).hexdigest()


def verify_webhook_signature(
    body: bytes, signature_header: str | None, secret: str | None = None
) -> bool:
    if not signature_header:
        return False
    provided = signature_header
    if "=" in signature_header:
        _, _, provided = signature_header.partition("=")
    expected = sign_webhook_body(body, secret)
    return hmac.compare_digest(expected, provided)


TRACKING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_tracking_code(length: int = 6) -> str:
    return "".join(secrets.choice(TRACKING_ALPHABET) for _ in range(length))


def generate_pickup_code() -> str:
    return f"{secrets.randbelow(10000):04d}"


def generate_otp_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


Role = Literal["customer", "operator", "admin"]
