"""Growth indicators for the console: sales, orders, ticket, customers and inventory,
each against the previous period of the same length."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ..auth.models import User
from ..catalog.models import OrderItem, Product, StockAlert
from ..orders.models import Order

REALIZED = ("COMPLETED", "DELIVERED")
# Confirmed: the order reached the counter (paid or pay-later) and was not undone.
NOT_CONFIRMED = ("CREATED", "AWAITING_PAYMENT", "CANCELLED", "REFUNDED")


def _pct(current: float, previous: float) -> float | None:
    if previous == 0:
        return None if current == 0 else 100.0
    return round((current - previous) / previous * 100, 1)


def _bounds(first: date, last: date, tz: ZoneInfo) -> tuple[datetime, datetime]:
    return datetime.combine(first, time.min, tzinfo=tz), datetime.combine(last, time.max, tzinfo=tz)


async def growth(session: AsyncSession, days: int) -> dict:
    tz = ZoneInfo(settings.store_timezone)
    today = datetime.now(tz).date()
    cur_first = today - timedelta(days=days - 1)
    prev_first = cur_first - timedelta(days=days)
    prev_last = cur_first - timedelta(days=1)
    cur_start, cur_end = _bounds(cur_first, today, tz)
    prev_start, prev_end = _bounds(prev_first, prev_last, tz)

    orders = (
        (await session.execute(select(Order).where(Order.created_at.between(prev_start, cur_end))))
        .scalars()
        .all()
    )

    def in_current(o: Order) -> bool:
        return o.created_at >= cur_start

    cur = [o for o in orders if in_current(o)]
    prev = [o for o in orders if not in_current(o)]

    def revenue(items: list[Order]) -> int:
        return sum(o.amount_cop for o in items if o.status in REALIZED)

    def confirmed(items: list[Order]) -> list[Order]:
        return [o for o in items if o.status not in NOT_CONFIRMED]

    cur_revenue, prev_revenue = revenue(cur), revenue(prev)
    cur_confirmed, prev_confirmed = confirmed(cur), confirmed(prev)
    realized_count = sum(1 for o in cur if o.status in REALIZED)

    daily = {
        (cur_first + timedelta(days=i)): {
            "date": (cur_first + timedelta(days=i)).isoformat(),
            "revenue": 0,
            "orders": 0,
        }
        for i in range(days)
    }
    by_service: dict[str, dict] = {}
    for o in cur:
        d = o.created_at.astimezone(tz).date()
        svc = by_service.setdefault(o.service, {"service": o.service, "revenue": 0, "orders": 0})
        if o.status not in NOT_CONFIRMED:
            daily[d]["orders"] += 1
            svc["orders"] += 1
        if o.status in REALIZED:
            daily[d]["revenue"] += o.amount_cop
            svc["revenue"] += o.amount_cop

    customers_total = await session.scalar(
        select(func.count()).select_from(User).where(User.role == "customer")
    )
    customers_new = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.role == "customer", User.created_at.between(cur_start, cur_end))
    )
    customers_prev = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.role == "customer", User.created_at.between(prev_start, prev_end))
    )
    offers = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.role == "customer", User.accepts_offers.is_(True))
    )

    top_rows = (
        await session.execute(
            select(
                Product.name,
                func.sum(OrderItem.quantity),
                func.sum(OrderItem.quantity * OrderItem.unit_price_cop),
            )
            .join(OrderItem, OrderItem.product_id == Product.id)
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.created_at.between(cur_start, cur_end), Order.status.in_(REALIZED))
            .group_by(Product.name)
            .order_by(func.sum(OrderItem.quantity).desc())
            .limit(8)
        )
    ).all()

    inventory_units = await session.scalar(
        select(func.coalesce(func.sum(Product.stock), 0)).where(
            Product.active.is_(True), Product.stock.is_not(None)
        )
    )
    inventory_value = await session.scalar(
        select(func.coalesce(func.sum(Product.stock * Product.price_cop), 0)).where(
            Product.active.is_(True), Product.stock.is_not(None)
        )
    )
    products_active = await session.scalar(
        select(func.count()).select_from(Product).where(Product.active.is_(True))
    )
    low_stock = await session.scalar(
        select(func.count()).select_from(StockAlert).where(StockAlert.resolved_at.is_(None))
    )
    awaiting_transfer = await session.scalar(
        select(func.count())
        .select_from(Order)
        .where(Order.status == "AWAITING_PAYMENT", Order.payment_method == "transfer")
    )

    return {
        "days": days,
        "from": cur_first.isoformat(),
        "to": today.isoformat(),
        "revenue": cur_revenue,
        "revenue_prev": prev_revenue,
        "revenue_growth_pct": _pct(cur_revenue, prev_revenue),
        "orders": len(cur_confirmed),
        "orders_prev": len(prev_confirmed),
        "orders_growth_pct": _pct(len(cur_confirmed), len(prev_confirmed)),
        "avg_ticket": round(cur_revenue / realized_count) if realized_count else 0,
        "by_service": sorted(by_service.values(), key=lambda s: s["revenue"], reverse=True),
        "daily": list(daily.values()),
        "customers_total": int(customers_total or 0),
        "customers_new": int(customers_new or 0),
        "customers_growth_pct": _pct(customers_new or 0, customers_prev or 0),
        "customers_accept_offers": int(offers or 0),
        "top_products": [
            {"name": name, "quantity": int(qty or 0), "revenue": int(rev or 0)}
            for name, qty, rev in top_rows
        ],
        "inventory_units": int(inventory_units or 0),
        "inventory_value": int(inventory_value or 0),
        "products_active": int(products_active or 0),
        "low_stock": int(low_stock or 0),
        "awaiting_transfer": int(awaiting_transfer or 0),
    }


async def customers(session: AsyncSession, users: list[User]) -> list[dict]:
    if not users:
        return []
    ids = [u.id for u in users]
    rows = (
        await session.execute(
            select(
                Order.customer_id,
                func.count(),
                func.sum(Order.amount_cop),
                func.max(Order.created_at),
            )
            .where(Order.customer_id.in_(ids), Order.status.in_(REALIZED))
            .group_by(Order.customer_id)
        )
    ).all()
    stats = {cid: (n, total, last) for cid, n, total, last in rows}
    out = []
    for u in users:
        n, total, last = stats.get(u.id, (0, 0, None))
        out.append(
            {
                "id": u.id,
                "name": u.name,
                "phone": u.phone,
                "email": u.email,
                "accepts_offers": u.accepts_offers,
                "has_password": u.password_hash is not None,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
                "orders": int(n or 0),
                "spent": int(total or 0),
                "last_order_at": last.isoformat() if last else None,
            }
        )
    return out
