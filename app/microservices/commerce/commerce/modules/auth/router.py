from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...db import get_session
from ...errors import ApiError
from ...ratelimit import client_ip, enforce, ip_hash, limiter
from . import service
from .dependencies import get_current_user
from .models import User
from .schemas import (
    LoginRequest,
    LogoutRequest,
    OtpRequest,
    OtpResponse,
    PasswordChange,
    ProfileUpdate,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserOut,
    VerifyRequest,
)

router = APIRouter(prefix="/auth", tags=["auth"])


async def _pair(session: AsyncSession, user: User, request: Request) -> TokenPair:
    refresh = await service.open_session(
        session, user, user_agent=request.headers.get("user-agent")
    )
    return TokenPair(
        access_token=service.issue_access(user),
        refresh_token=refresh,
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenPair, status_code=201)
async def register(
    body: RegisterRequest, request: Request, session: AsyncSession = Depends(get_session)
):
    enforce(request, "register", limit=5)
    if not body.accepts_privacy:
        raise ApiError(
            "privacy_required",
            422,
            "Debes aceptar la política de tratamiento de datos.",
            "accepts_privacy",
        )
    user = await service.register_customer(
        session,
        name=body.name,
        raw_phone=body.phone,
        email=body.email,
        password=body.password,
        accepts_offers=body.accepts_offers,
        ip_hash=ip_hash(client_ip(request)),
    )
    from ..bonus.service import welcome_new_customer

    await welcome_new_customer(session, user)
    return await _pair(session, user, request)


@router.post("/login", response_model=TokenPair)
async def login(body: LoginRequest, request: Request, session: AsyncSession = Depends(get_session)):
    enforce(request, "login")
    user = await service.login(session, body.login_id, body.password)
    return await _pair(session, user, request)


@router.post("/otp", response_model=OtpResponse)
async def request_otp(
    body: OtpRequest, request: Request, session: AsyncSession = Depends(get_session)
):
    enforce(request, "otp", limit=5)
    phone, code = await service.request_otp(session, body.phone)
    if not limiter.hit(f"otp-phone:{phone}", 3, window_s=600):
        raise ApiError("rate_limited", 429, "Ya enviamos varios códigos. Espera unos minutos.")

    from ..notify.channels import sms, whatsapp
    from ..notify.service import enqueue, whatsapp_digits

    text = f"Tu código de Elite Intel es {code}. Vence en 5 minutos. No lo compartas."
    channel = "whatsapp" if whatsapp.configured() else "sms" if sms.configured() else None
    if channel:
        await enqueue(
            session,
            channel=channel,
            recipient=whatsapp_digits(phone),
            body=text,
            kind="customer.otp",
        )
    return OtpResponse(
        sent=channel is not None or settings.otp_dev_echo,
        channel=channel,
        dev_code=code if settings.otp_dev_echo else None,
    )


@router.post("/verify", response_model=TokenPair)
async def verify_otp(
    body: VerifyRequest, request: Request, session: AsyncSession = Depends(get_session)
):
    enforce(request, "verify")
    user = await service.verify_otp(session, body.phone, body.code)
    return await _pair(session, user, request)


@router.post("/refresh", response_model=TokenPair)
async def refresh(
    body: RefreshRequest, request: Request, session: AsyncSession = Depends(get_session)
):
    enforce(request, "refresh", limit=60)
    user, token = await service.rotate_session(
        session, body.refresh_token, user_agent=request.headers.get("user-agent")
    )
    return TokenPair(
        access_token=service.issue_access(user),
        refresh_token=token,
        user=UserOut.model_validate(user),
    )


@router.post("/logout", status_code=204)
async def logout(body: LogoutRequest, session: AsyncSession = Depends(get_session)):
    if body.refresh_token:
        await service.close_session(session, body.refresh_token)


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
async def update_me(
    body: ProfileUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    updated = await service.update_profile(
        session, user, name=body.name, email=body.email, accepts_offers=body.accepts_offers
    )
    return UserOut.model_validate(updated)


@router.post("/password", status_code=204)
async def change_password(
    body: PasswordChange,
    request: Request,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    enforce(request, "password", limit=5)
    await service.change_password(session, user, body.current_password, body.new_password)
