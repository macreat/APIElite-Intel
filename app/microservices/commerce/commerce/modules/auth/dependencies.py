from dataclasses import dataclass

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ...security import decode_token
from .models import User
from .service import get_user

_bearer = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    id: str
    role: str


async def get_current_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser:
    if credentials is None:
        raise ApiError("unauthorized", 401, "Missing bearer token.")
    try:
        payload = decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise ApiError("token_expired", 401, "Token expired.") from None
    except jwt.InvalidTokenError:
        raise ApiError("unauthorized", 401, "Invalid token.") from None
    if payload.get("type") != "access":
        raise ApiError("unauthorized", 401, "Not an access token.")
    return CurrentUser(id=payload["sub"], role=payload["role"])


async def get_current_user(
    claims: CurrentUser = Depends(get_current_claims),
    session: AsyncSession = Depends(get_session),
) -> User:
    user = await get_user(session, claims.id)
    if user is None or not user.active:
        raise ApiError("unauthorized", 401, "User not found.")
    return user


async def optional_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> CurrentUser | None:
    """The signed-in user when a valid token is present; guests (or stale tokens) get None,
    so ordering never fails because of an expired session."""
    if credentials is None:
        return None
    try:
        return await get_current_claims(credentials)
    except ApiError:
        return None


def require_roles(*roles: str):
    async def dependency(claims: CurrentUser = Depends(get_current_claims)) -> CurrentUser:
        if claims.role not in roles:
            raise ApiError("forbidden", 403, "You do not have access to this resource.")
        return claims

    return dependency
