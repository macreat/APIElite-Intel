from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ...bus import bus
from ...db import AsyncSessionLocal
from ...errors import ApiError
from ...text import normalize
from ..agent import payloads as agent_payloads
from ..orders import hooks as order_hooks
from ..orders.models import Order
from ..orders.service import create_order, find_by_idempotency_key, transition
from ..payments.service import create_checkout
from .models import Category, OrderItem, Product, StockAlert
from .schemas import CartItemIn

PAGE_SIZE_MAX = 60
PAGE_SIZE_DEFAULT = 24


async def list_categories(session: AsyncSession) -> list[dict]:
    result = await session.execute(
        select(Category, func.count(Product.id))
        .outerjoin(Product, Product.category_id == Category.id)
        .group_by(Category.id)
        .order_by(Category.name.asc())
    )
    return [
        {"id": c.id, "slug": c.slug, "name": c.name, "product_count": count}
        for c, count in result.all()
    ]


async def list_products(
    session: AsyncSession,
    *,
    q: str | None,
    category: str | None,
    in_stock: bool | None,
    page: int,
    page_size: int | None,
    active_only: bool = True,
) -> tuple[list[Product], int]:
    size = min(page_size or PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX)

    base = select(Product).outerjoin(Category, Product.category_id == Category.id)
    if active_only:
        base = base.where(Product.active.is_(True))
    if category:
        base = base.where(Category.slug == category)
    if in_stock is not None:
        if in_stock:
            base = base.where((Product.stock.is_(None)) | (Product.stock > 0))
        else:
            base = base.where(Product.stock == 0)
    if q and q.strip():
        base = base.where(Product.name_search.like(f"%{normalize(q.strip())}%"))

    total = await session.scalar(
        select(func.count()).select_from(base.with_only_columns(Product.id).subquery())
    )
    result = await session.execute(
        base.options(selectinload(Product.category))
        .order_by(Product.name.asc())
        .offset((page - 1) * size)
        .limit(size)
    )
    return list(result.scalars().all()), total or 0


async def get_product(session: AsyncSession, product_id: int) -> Product:
    product = await session.get(Product, product_id)
    if product is None:
        raise ApiError("not_found", 404, "Product not found.")
    return product


async def checkout(
    session: AsyncSession,
    *,
    items: list[CartItemIn],
    payment_method: str,
    customer_name: str | None,
    customer_phone: str | None,
    idempotency_key: str,
    customer_id: str | None = None,
) -> tuple[Order, str | None]:
    existing = await find_by_idempotency_key(session, idempotency_key)
    if existing is not None:
        return existing, None

    if not items:
        raise ApiError("empty_cart", 422, "The cart is empty.", "items")

    products: dict[int, Product] = {}
    amount_cop = 0
    for item in items:
        product = await session.get(Product, item.product_id)
        if product is None or not product.active:
            raise ApiError("not_found", 404, f"Product {item.product_id} not found.", "items")
        if product.stock is not None and product.stock < item.quantity:
            raise ApiError(
                "insufficient_stock",
                409,
                f"Not enough stock for {product.name}.",
                "items",
            )
        products[item.product_id] = product
        amount_cop += product.price_cop * item.quantity

    order = await create_order(
        session,
        service="catalog",
        amount_cop=amount_cop,
        payment_method=payment_method,
        idempotency_key=idempotency_key,
        customer_id=customer_id,
        customer_name=customer_name,
        customer_phone=customer_phone,
        with_pickup_code=True,
    )

    for item in items:
        product = products[item.product_id]
        session.add(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=item.quantity,
                unit_price_cop=product.price_cop,
            )
        )
    await session.commit()

    checkout_url = None
    if payment_method == "online":
        _, checkout_url = await create_checkout(session, order.id)
    else:
        order = await transition(
            session, order, "PENDING_OPERATOR", actor_type="customer", source="checkout"
        )

    return order, checkout_url


async def _decrement_stock_hook(session: AsyncSession, order: Order) -> None:
    """Pre-commit hook: reserve stock for catalog orders entering PENDING_OPERATOR."""
    if order.service != "catalog":
        return
    result = await session.execute(select(OrderItem).where(OrderItem.order_id == order.id))
    for item in result.scalars().all():
        product = await session.get(Product, item.product_id)
        if product is None or product.stock is None:
            continue
        if product.stock < item.quantity:
            raise ApiError(
                "insufficient_stock", 409, f"Not enough stock for {product.name}.", "items"
            )
        product.stock -= item.quantity
        session.add(product)


async def _stock_alert_check(payload: dict) -> None:
    order = payload["order"]
    if order.service != "catalog" or payload["to_status"] != "PENDING_OPERATOR":
        return
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(OrderItem).where(OrderItem.order_id == order.id))
        for item in result.scalars().all():
            product = await session.get(Product, item.product_id)
            if product is None or product.stock is None:
                continue
            if product.stock <= product.low_stock_threshold:
                session.add(StockAlert(product_id=product.id, stock=product.stock))
                await session.commit()
                await bus.publish(
                    "stock.low",
                    {
                        "product_id": product.id,
                        "product_name": product.name,
                        "stock": product.stock,
                    },
                )


async def list_active_alerts(session: AsyncSession) -> list[dict]:
    result = await session.execute(
        select(StockAlert, Product)
        .join(Product, Product.id == StockAlert.product_id)
        .where(StockAlert.resolved_at.is_(None))
        .order_by(StockAlert.created_at.desc())
    )
    return [
        {
            "product_id": product.id,
            "product_name": product.name,
            "stock": alert.stock,
            "created_at": alert.created_at,
        }
        for alert, product in result.all()
    ]


async def dispatch_payload(session: AsyncSession, order: Order) -> dict:
    result = await session.execute(select(OrderItem).where(OrderItem.order_id == order.id))
    items_out = []
    for item in result.scalars().all():
        product = await session.get(Product, item.product_id)
        items_out.append(
            {
                "sku": product.sku if product else str(item.product_id),
                "name": product.name if product else "",
                "quantity": item.quantity,
            }
        )
    return {"pickup_code": order.pickup_code, "items": items_out}


def wire() -> None:
    order_hooks.on_enter("PENDING_OPERATOR", _decrement_stock_hook)
    bus.subscribe("order.status_changed", _stock_alert_check)
    agent_payloads.register("catalog", dispatch_payload)
