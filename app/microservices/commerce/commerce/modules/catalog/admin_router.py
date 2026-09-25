from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...errors import ApiError
from ...text import normalize, slugify
from ..auth.dependencies import require_roles
from . import service
from .models import Category, Product
from .schemas import ProductCreate, ProductOut, ProductUpdate

router = APIRouter(prefix="/admin/products", tags=["admin-catalog"])
_admin = require_roles("admin")


@router.get("", response_model=list[ProductOut])
async def list_all(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    result = await session.execute(select(Product).order_by(Product.name.asc()))
    return [ProductOut.model_validate(p) for p in result.scalars().all()]


async def _unique_sku(session: AsyncSession, name: str) -> str:
    base = slugify(name)[:50] or "producto"
    candidate, n = base, 1
    while (await session.execute(select(Product.id).where(Product.sku == candidate))).first():
        n += 1
        candidate = f"{base}-{n}"
    return candidate


@router.post("", response_model=ProductOut, status_code=201)
async def create_product(
    body: ProductCreate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    data = body.model_dump()
    if data["sku"]:
        taken = await session.execute(select(Product.id).where(Product.sku == data["sku"]))
        if taken.first() is not None:
            raise ApiError("sku_taken", 409, "Another product already uses this SKU.", "sku")
    else:
        data["sku"] = await _unique_sku(session, body.name)
    product = Product(**data)
    product.name_search = normalize(product.name)
    session.add(product)
    await session.commit()
    await session.refresh(product)
    return ProductOut.model_validate(product)


@router.patch("/{product_id}", response_model=ProductOut)
async def update_product(
    product_id: int,
    body: ProductUpdate,
    session: AsyncSession = Depends(get_session),
    _=Depends(_admin),
):
    product = await session.get(Product, product_id)
    if product is None:
        raise ApiError("not_found", 404, "Product not found.")
    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(product, field, value)
    if "name" in updates:
        product.name_search = normalize(product.name)
    session.add(product)
    await session.commit()
    await session.refresh(product)
    return ProductOut.model_validate(product)


@router.delete("/{product_id}", response_model=ProductOut)
async def deactivate_product(
    product_id: int, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    product = await session.get(Product, product_id)
    if product is None:
        raise ApiError("not_found", 404, "Product not found.")
    product.active = False
    session.add(product)
    await session.commit()
    await session.refresh(product)
    return ProductOut.model_validate(product)


categories_router = APIRouter(prefix="/admin/categories", tags=["admin-catalog"])


class CategoryCreate(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]+$", max_length=60)
    name: str = Field(min_length=1, max_length=120)


@categories_router.get("")
async def list_all_categories(session: AsyncSession = Depends(get_session), _=Depends(_admin)):
    return await service.list_categories(session)


@categories_router.post("", status_code=201)
async def create_category(
    body: CategoryCreate, session: AsyncSession = Depends(get_session), _=Depends(_admin)
):
    category = Category(slug=body.slug, name=body.name)
    session.add(category)
    await session.commit()
    await session.refresh(category)
    return {"id": category.id, "slug": category.slug, "name": category.name, "product_count": 0}
