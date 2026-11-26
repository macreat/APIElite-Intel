from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...ratelimit import enforce
from ..auth.dependencies import get_current_user
from ..auth.models import User
from . import service
from .schemas import BonusOut

router = APIRouter(prefix="/bonus", tags=["bonus"])


@router.get("/me", response_model=BonusOut | None)
async def my_bonus(
    user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)
):
    """The signed-in customer's welcome bonus (issued now for accounts made before it existed)."""
    bonus, _ = await service.ensure_welcome(session, user)
    return service.to_out(bonus) if bonus else None


@router.get("/check", response_model=BonusOut)
async def check_code(
    request: Request,
    code: str = Query(min_length=4, max_length=20),
    service_name: str | None = Query(default=None, alias="service", max_length=20),
    session: AsyncSession = Depends(get_session),
):
    """Validate a typed code before ordering. Rate limited so codes cannot be guessed."""
    enforce(request, "bonus_check", limit=20)
    return await service.check(session, code, service_name)
