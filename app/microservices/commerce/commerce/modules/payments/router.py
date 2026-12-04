from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...db import get_session
from ...errors import ApiError
from . import service
from .schemas import SandboxDecision, SandboxSummary

router = APIRouter(prefix="/payments", tags=["payments"])


def _sandbox_available() -> None:
    if not settings.online_payments_enabled:
        raise ApiError("not_found", 404, "Online payment is not available.")


@router.get("/methods")
async def payment_methods():
    """What the storefront may offer. Online stays off in production until a real gateway exists."""
    return {
        "store": True,
        "cod": True,
        "online": settings.online_payments_enabled,
        "transfer": service.transfer_details(),
        "prepay_threshold_cop": settings.prepay_threshold_cop,
        "deposit_percent": settings.deposit_percent,
    }


@router.get("/sandbox/{token}", response_model=SandboxSummary)
async def sandbox_summary(token: str, session: AsyncSession = Depends(get_session)):
    _sandbox_available()
    return await service.get_summary(session, token)


@router.post("/sandbox/{token}")
async def sandbox_decide(
    token: str, body: SandboxDecision, session: AsyncSession = Depends(get_session)
):
    _sandbox_available()
    return await service.sandbox_decide(session, token, body.decision)


@router.post("/webhook")
async def webhook(request: Request, session: AsyncSession = Depends(get_session)):
    raw_body = await request.body()
    signature = request.headers.get("X-Signature")
    return await service.process_webhook(session, raw_body, signature)
