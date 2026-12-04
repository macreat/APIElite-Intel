"""First-party, anonymous visit analytics: views, time on site and what visitors look for."""

import re
from datetime import UTC, date, datetime, time, timedelta
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ..orders.models import Order
from .models import AnalyticsEvent, PageView, Visit

# A visit pings at most every 15 s while visible; anything larger is clamped.
MAX_PING_SECONDS = 60
EVENT_NAMES = {
    "cta_recarga_casa",
    "bemovil_service",
    "whatsapp_print",
    "whatsapp_contact",
    "maps_directions",
    "product_category",
    "signup",
    "review_click",
    "qr_scan",
    "virtual_tour",
    "social_follow",
}


def clean_path(path: str) -> str:
    path = (path or "/").split("?")[0].split("#")[0][:200] or "/"
    # Tracking codes and ids would make every order its own "page".
    path = re.sub(r"^/pedido/[^/]+", "/pedido/:codigo", path)
    path = re.sub(r"^/pago/[^/]+", "/pago/:token", path)
    path = re.sub(r"^/tienda/\d+", "/tienda/:producto", path)
    return path


def referrer_host(referrer: str | None) -> str | None:
    if not referrer:
        return None
    host = urlsplit(referrer).hostname
    if not host:
        return None
    own = urlsplit(settings.public_base_url).hostname
    return None if host == own else host[:120]


async def _visit(session: AsyncSession, visit_id: str) -> Visit | None:
    return await session.get(Visit, visit_id)


async def pageview(
    session: AsyncSession, visit_id: str, path: str, referrer: str | None, device: str
) -> None:
    path = clean_path(path)
    now = datetime.now(UTC)
    visit = await _visit(session, visit_id)
    if visit is None:
        session.add(
            Visit(
                id=visit_id,
                started_at=now,
                last_seen_at=now,
                landing_path=path,
                referrer_host=referrer_host(referrer),
                device=device if device in ("mobile", "desktop") else "desktop",
                page_count=0,
                duration_s=0,
            )
        )
        # Commit the visit on its own: the page view references it, and two first requests of
        # the same visit can race. The loser of the race just uses the winner's row.
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
        visit = await _visit(session, visit_id)
        if visit is None:
            return
    visit.page_count += 1
    visit.last_seen_at = now
    session.add(PageView(visit_id=visit_id, path=path, at=now))
    await session.commit()


async def ping(session: AsyncSession, visit_id: str, path: str, seconds: int) -> None:
    visit = await _visit(session, visit_id)
    if visit is None:
        return
    seconds = max(0, min(int(seconds), MAX_PING_SECONDS))
    visit.duration_s += seconds
    visit.last_seen_at = datetime.now(UTC)
    result = await session.execute(
        select(PageView)
        .where(PageView.visit_id == visit_id, PageView.path == clean_path(path))
        .order_by(PageView.id.desc())
        .limit(1)
    )
    view = result.scalar_one_or_none()
    if view is not None:
        view.duration_s += seconds
    await session.commit()


async def event(session: AsyncSession, visit_id: str | None, name: str, label: str | None) -> None:
    if name not in EVENT_NAMES:
        return
    if visit_id and await _visit(session, visit_id) is None:
        visit_id = None
    session.add(AnalyticsEvent(visit_id=visit_id, name=name, label=(label or "")[:80] or None))
    await session.commit()


def _period(days: int) -> tuple[datetime, datetime, list[date]]:
    tz = ZoneInfo(settings.store_timezone)
    today = datetime.now(tz).date()
    first = today - timedelta(days=days - 1)
    start = datetime.combine(first, time.min, tzinfo=tz)
    end = datetime.combine(today, time.max, tzinfo=tz)
    return start, end, [first + timedelta(days=i) for i in range(days)]


async def summary(session: AsyncSession, days: int) -> dict:
    start, end, day_list = _period(days)
    tz = ZoneInfo(settings.store_timezone)

    visits = (
        (await session.execute(select(Visit).where(Visit.started_at.between(start, end))))
        .scalars()
        .all()
    )
    views = (
        (await session.execute(select(PageView).where(PageView.at.between(start, end))))
        .scalars()
        .all()
    )

    daily = {d: {"date": d.isoformat(), "visits": 0, "pageviews": 0} for d in day_list}
    for v in visits:
        d = v.started_at.astimezone(tz).date()
        if d in daily:
            daily[d]["visits"] += 1
    for pv in views:
        d = pv.at.astimezone(tz).date()
        if d in daily:
            daily[d]["pageviews"] += 1

    pages: dict[str, dict] = {}
    for pv in views:
        entry = pages.setdefault(pv.path, {"path": pv.path, "views": 0, "seconds": 0})
        entry["views"] += 1
        entry["seconds"] += pv.duration_s
    top_pages = sorted(pages.values(), key=lambda p: p["views"], reverse=True)[:12]
    for entry in top_pages:
        entry["avg_seconds"] = round(entry.pop("seconds") / entry["views"]) if entry["views"] else 0

    total_duration = sum(v.duration_s for v in visits)
    bounces = sum(1 for v in visits if v.page_count <= 1)
    devices = {"mobile": 0, "desktop": 0}
    referrers: dict[str, int] = {}
    for v in visits:
        devices[v.device] = devices.get(v.device, 0) + 1
        if v.referrer_host:
            referrers[v.referrer_host] = referrers.get(v.referrer_host, 0) + 1

    events_rows = (
        await session.execute(
            select(AnalyticsEvent.name, AnalyticsEvent.label, func.count())
            .where(AnalyticsEvent.at.between(start, end))
            .group_by(AnalyticsEvent.name, AnalyticsEvent.label)
            .order_by(func.count().desc())
        )
    ).all()

    orders_rows = (
        await session.execute(
            select(Order.service, func.count())
            .where(Order.created_at.between(start, end), Order.status != "CANCELLED")
            .group_by(Order.service)
            .order_by(func.count().desc())
        )
    ).all()

    from ..bemovil.models import BemovilRequest

    bemovil_rows = (
        await session.execute(
            select(BemovilRequest.category_name, func.count())
            .join(Order, Order.id == BemovilRequest.order_id)
            .where(Order.created_at.between(start, end))
            .group_by(BemovilRequest.category_name)
            .order_by(func.count().desc())
        )
    ).all()

    return {
        "days": days,
        "visits": len(visits),
        "pageviews": len(views),
        "avg_visit_seconds": round(total_duration / len(visits)) if visits else 0,
        "total_seconds": total_duration,
        "bounce_rate": round(bounces / len(visits), 3) if visits else 0,
        "daily": list(daily.values()),
        "top_pages": top_pages,
        "devices": devices,
        "referrers": [
            {"host": h, "visits": n}
            for h, n in sorted(referrers.items(), key=lambda kv: kv[1], reverse=True)[:8]
        ],
        "events": [{"name": n, "label": label, "count": c} for n, label, c in events_rows],
        "orders_by_service": [{"service": s, "orders": c} for s, c in orders_rows],
        "bemovil_by_category": [{"category": s, "orders": c} for s, c in bemovil_rows],
    }
