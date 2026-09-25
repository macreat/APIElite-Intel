import jwt
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...db import get_session
from ...errors import ApiError
from ...security import JWT_ALGORITHM
from . import service
from .schemas import (
    LoginRequest,
    OtpRequest,
    OtpResponse,
    RefreshRequest,
    TokenPair,
    UserOut,
    VerifyRequest,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _pair(user) -> TokenPair:
    return TokenPair(
        access_token=service.issue_access(user),
        refresh_token=service.issue_refresh(user),
        user=UserOut.model_validate(user),
    )


@router.post("/otp", response_model=OtpResponse)
async def request_otp(body: OtpRequest, session: AsyncSession = Depends(get_session)):
    _, code = await service.request_otp(session, body.phone)
    return OtpResponse(sent=True, dev_code=code if settings.otp_dev_echo else None)


@router.post("/verify", response_model=TokenPair)
async def verify_otp(body: VerifyRequest, session: AsyncSession = Depends(get_session)):
    user = await service.verify_otp(session, body.phone, body.code)
    return _pair(user)


@router.post("/login", response_model=TokenPair)
async def login(body: LoginRequest, session: AsyncSession = Depends(get_session)):
    user = await service.login_staff(session, body.email, body.password)
    return _pair(user)


@router.post("/refresh", response_model=TokenPair)
async def refresh(body: RefreshRequest, session: AsyncSession = Depends(get_session)):
    try:
        payload = jwt.decode(body.refresh_token, settings.jwt_secret, algorithms=[JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        raise ApiError("unauthorized", 401, "Invalid refresh token.") from None
    if payload.get("type") != "refresh":
        raise ApiError("unauthorized", 401, "Not a refresh token.")
    user = await service.get_user(session, payload["sub"])
    if user is None:
        raise ApiError("unauthorized", 401, "User not found.")
    return _pair(user)
