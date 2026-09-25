"""Idempotent seeding: only inserts when the relevant table is empty."""

import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .modules.agent.service import bootstrap_device
from .modules.auth.service import create_staff
from .modules.catalog.models import Category, Product
from .modules.printing.models import PrintRate
from .modules.topups.models import Operator, Plan
from .text import normalize, slugify


def _load(path: str) -> dict:
    p = Path(path)
    if not p.exists():
        return {}
    with p.open(encoding="utf-8") as f:
        return json.load(f)


async def seed_topups(session: AsyncSession) -> None:
    count = await session.scalar(select(func.count()).select_from(Operator))
    if count:
        return
    data = _load(settings.seed_topups_file)
    for op in data.get("operators", []):
        session.add(Operator(id=op["id"], name=op["name"], color=op.get("color")))
    await session.commit()
    for plan in data.get("plans", []):
        session.add(
            Plan(
                id=plan["id"],
                operator_id=plan["operator_id"],
                name=plan["name"],
                kind=plan["kind"],
                amount_cop=plan["amount_cop"],
                validity_days=plan.get("validity_days"),
                data_gb=plan.get("data_gb"),
                reference=plan.get("reference", True),
            )
        )
    await session.commit()


async def seed_print_rates(session: AsyncSession) -> None:
    count = await session.scalar(select(func.count()).select_from(PrintRate))
    if count:
        return
    data = _load(settings.seed_print_rates_file)
    for rate in data.get("rates", []):
        session.add(
            PrintRate(
                key=rate["key"],
                price_cop=rate["price_cop"],
                reference=rate.get("reference", True),
            )
        )
    await session.commit()


async def seed_catalog(session: AsyncSession) -> None:
    count = await session.scalar(select(func.count()).select_from(Product))
    if count:
        return
    data = _load(settings.seed_catalog_file)

    categories: dict[str, Category] = {}
    for cat in data.get("categories", []):
        slug = cat.get("slug") or slugify(cat["name"])
        category = Category(slug=slug, name=cat["name"])
        categories[slug] = category
        session.add(category)
    await session.commit()

    for prod in data.get("products", []):
        slug = prod.get("category")
        category = categories.get(slug)
        session.add(
            Product(
                sku=prod["sku"],
                name=prod["name"],
                name_search=normalize(prod["name"]),
                category_id=category.id if category else None,
                price_cop=prod["price_cop"],
                stock=prod.get("stock"),
            )
        )
    await session.commit()


async def seed_staff(session: AsyncSession) -> None:
    await create_staff(
        session,
        email=settings.admin_email,
        password=settings.admin_password,
        role="admin",
        name="Admin",
    )
    await create_staff(
        session,
        email=settings.operator_email,
        password=settings.operator_password,
        role="operator",
        name="Operador",
    )


async def seed_all(session: AsyncSession) -> None:
    await seed_topups(session)
    await seed_print_rates(session)
    await seed_catalog(session)
    await seed_staff(session)
    await bootstrap_device(session)
