"""Idempotent seeding that never overwrites the owner's edits.

Every start-up syncs the seed files into the database:
- rows that do not exist yet are inserted (new plans, new print types, new products);
- plans still marked as reference values are refreshed from the seed, and reference plans
  the seed no longer lists are deactivated;
- rows the owner created or edited from the console are left untouched.
"""

import json
from pathlib import Path

from sqlalchemy import select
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
    data = _load(settings.seed_topups_file)
    if not data:
        return
    operators = {o.id: o for o in (await session.execute(select(Operator))).scalars()}
    for op in data.get("operators", []):
        if op["id"] not in operators:
            session.add(Operator(id=op["id"], name=op["name"], color=op.get("color")))
    await session.commit()

    plans = {p.id: p for p in (await session.execute(select(Plan))).scalars()}
    seeded_ids = set()
    for item in data.get("plans", []):
        seeded_ids.add(item["id"])
        values = {
            "operator_id": item["operator_id"],
            "name": item["name"],
            "kind": item["kind"],
            "amount_cop": item["amount_cop"],
            "validity_days": item.get("validity_days"),
            "data_gb": item.get("data_gb"),
            "description": item.get("description"),
            "reference": item.get("reference", True),
        }
        existing = plans.get(item["id"])
        if existing is None:
            session.add(Plan(id=item["id"], active=True, **values))
        elif existing.reference:
            # Never edited by the owner: keep it in step with the seed.
            for field, value in values.items():
                setattr(existing, field, value)
    for plan in plans.values():
        if plan.reference and plan.id not in seeded_ids:
            plan.active = False
    await session.commit()


async def seed_print_rates(session: AsyncSession) -> None:
    data = _load(settings.seed_print_rates_file)
    existing = {r.key for r in (await session.execute(select(PrintRate))).scalars()}
    for rate in data.get("rates", []):
        if rate["key"] in existing:
            continue
        session.add(
            PrintRate(
                key=rate["key"],
                price_cop=rate["price_cop"],
                reference=rate.get("reference", True),
            )
        )
    await session.commit()


async def seed_catalog(session: AsyncSession) -> None:
    data = _load(settings.seed_catalog_file)
    if not data:
        return
    categories = {c.slug: c for c in (await session.execute(select(Category))).scalars()}
    for cat in data.get("categories", []):
        slug = cat.get("slug") or slugify(cat["name"])
        if slug not in categories:
            category = Category(slug=slug, name=cat["name"])
            session.add(category)
            categories[slug] = category
    await session.commit()

    skus = set((await session.execute(select(Product.sku))).scalars())
    for prod in data.get("products", []):
        if prod["sku"] in skus:
            continue
        category = categories.get(prod.get("category"))
        session.add(
            Product(
                sku=prod["sku"],
                name=prod["name"],
                name_search=normalize(prod["name"]),
                category_id=category.id if category else None,
                price_cop=prod["price_cop"],
                stock=prod.get("stock"),
                description=prod.get("description"),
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


def seed_payment_qr() -> None:
    """The store's Nequi / Bre-B QR from the repo, the first time the server starts with it.

    It lands in the media folder like a QR uploaded from the console, so Ajustes can replace or
    remove it. A marker keeps a removed QR from coming back on the next restart, and a QR that
    is already there is never overwritten.
    """
    source = Path(settings.seed_payment_qr_file) if settings.seed_payment_qr_file else None
    if source is None or not source.is_file():
        return
    folder = Path(settings.media_dir)
    marker = folder / ".qr-seeded"
    if marker.exists():
        return
    folder.mkdir(parents=True, exist_ok=True)
    if not any((folder / f"qr.{ext}").exists() for ext in ("png", "jpg", "webp")):
        (folder / "qr.jpg").write_bytes(source.read_bytes())
    marker.write_text(source.name)


async def seed_all(session: AsyncSession) -> None:
    seed_payment_qr()
    await seed_topups(session)
    await seed_print_rates(session)
    await seed_catalog(session)
    await seed_staff(session)
    await bootstrap_device(session)
