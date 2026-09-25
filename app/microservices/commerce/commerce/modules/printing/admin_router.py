from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ..auth.dependencies import require_roles
from .models import PrintRate
from .schemas import PrintRateOut


class PrintRateUpdate(BaseModel):
    price_cop: int = Field(ge=0)


router = APIRouter(prefix="/admin/print-rates", tags=["admin-printing"])
_admin = require_roles("admin")


@router.get("", response_model=list[PrintRateOut])
async def list_all(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    result = await session.execute(select(PrintRate))
    return [PrintRateOut.model_validate(r) for r in result.scalars().all()]


@router.patch("/{key}", response_model=PrintRateOut)
async def update_rate(
    key: str, body: PrintRateUpdate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    price_cop = body.price_cop
    rate = await session.get(PrintRate, key)
    if rate is None:
        raise ApiError("not_found", 404, "Print rate not found.")
    rate.price_cop = price_cop
    rate.reference = False
    session.add(rate)
    await session.commit()
    await session.refresh(rate)
    return PrintRateOut.model_validate(rate)
