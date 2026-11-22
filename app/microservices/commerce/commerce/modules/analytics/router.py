from typing import Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...ratelimit import client_ip, limiter
from . import service

router = APIRouter(prefix="/analytics", tags=["analytics"])


class CollectIn(BaseModel):
    visit_id: str = Field(min_length=16, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    type: Literal["pageview", "ping", "event"]
    path: str = Field(default="/", max_length=500)
    referrer: str | None = Field(default=None, max_length=500)
    device: Literal["mobile", "desktop"] = "desktop"
    seconds: int = Field(default=0, ge=0, le=600)
    name: str | None = Field(default=None, max_length=40)
    label: str | None = Field(default=None, max_length=80)


@router.post("/collect", status_code=204)
async def collect(body: CollectIn, request: Request, session: AsyncSession = Depends(get_session)):
    """Fire and forget from the storefront (also through navigator.sendBeacon). Over-limit or
    unknown input is dropped silently: analytics must never break or slow the site."""
    if not limiter.hit(f"analytics:{client_ip(request)}", 120):
        return Response(status_code=204)
    if body.type == "pageview":
        await service.pageview(session, body.visit_id, body.path, body.referrer, body.device)
    elif body.type == "ping":
        await service.ping(session, body.visit_id, body.path, body.seconds)
    elif body.name:
        await service.event(session, body.visit_id, body.name, body.label)
    return Response(status_code=204)
