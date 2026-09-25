from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from . import service
from .schemas import SandboxDecision, SandboxSummary

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("/sandbox/{token}", response_model=SandboxSummary)
async def sandbox_summary(token: str, session: AsyncSession = Depends(get_session)):
    return await service.get_summary(session, token)


@router.post("/sandbox/{token}")
async def sandbox_decide(
    token: str, body: SandboxDecision, session: AsyncSession = Depends(get_session)
):
    return await service.sandbox_decide(session, token, body.decision)


@router.post("/webhook")
async def webhook(request: Request, session: AsyncSession = Depends(get_session)):
    raw_body = await request.body()
    signature = request.headers.get("X-Signature")
    return await service.process_webhook(session, raw_body, signature)
