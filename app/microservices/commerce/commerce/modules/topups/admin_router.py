from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ...text import slugify
from ..auth.dependencies import require_roles
from .models import Operator, Plan
from .schemas import PlanCreate, PlanOut, PlanUpdate

router = APIRouter(prefix="/admin/plans", tags=["admin-topups"])
_admin = require_roles("admin")


@router.get("", response_model=list[PlanOut])
async def list_all(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    result = await session.execute(select(Plan).order_by(Plan.id.asc()))
    return [PlanOut.model_validate(p) for p in result.scalars().all()]


@router.post("", response_model=PlanOut, status_code=201)
async def create_plan(
    body: PlanCreate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    if await session.get(Operator, body.operator_id) is None:
        raise ApiError("not_found", 404, "Operator not found.", "operator_id")
    base = f"{body.operator_id}-{slugify(body.name)}"[:60]
    plan_id, n = base, 1
    while await session.get(Plan, plan_id) is not None:
        n += 1
        plan_id = f"{base}-{n}"
    plan = Plan(id=plan_id, **body.model_dump())
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return PlanOut.model_validate(plan)


@router.patch("/{plan_id}", response_model=PlanOut)
async def update_plan(
    plan_id: str, body: PlanUpdate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    plan = await session.get(Plan, plan_id)
    if plan is None:
        raise ApiError("not_found", 404, "Plan not found.")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(plan, field, value)
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return PlanOut.model_validate(plan)


@router.delete("/{plan_id}", response_model=PlanOut)
async def deactivate_plan(
    plan_id: str, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    plan = await session.get(Plan, plan_id)
    if plan is None:
        raise ApiError("not_found", 404, "Plan not found.")
    plan.active = False
    session.add(plan)
    await session.commit()
    await session.refresh(plan)
    return PlanOut.model_validate(plan)
