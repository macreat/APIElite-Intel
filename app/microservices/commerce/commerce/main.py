"""Elite Intel commerce-core service.

One FastAPI app holds every SPEC service (auth, orders, top-ups, printing,
catalog, payments, notifications, agent channel, admin console, connector) as
a decoupled module with its own tables, schemas and routers. Modules talk
through `orders.hooks` (pre-commit) and `bus` (post-commit) -- never through
each other's routers.
"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .bus import bus
from .config import settings
from .db import AsyncSessionLocal, engine, init_db
from .errors import register_error_handlers
from .modules.admin import hub as admin_hub
from .modules.admin import insights_router as admin_insights_router
from .modules.admin import router as admin_router
from .modules.agent import dispatcher as agent_dispatcher
from .modules.agent import router as agent_router
from .modules.agent.hub import hub as agent_hub_instance
from .modules.analytics import router as analytics_router
from .modules.auth import router as auth_router
from .modules.bemovil import router as bemovil_router
from .modules.bemovil import service as bemovil_service
from .modules.bonus import router as bonus_router
from .modules.bonus import service as bonus_service
from .modules.catalog import admin_router as catalog_admin_router
from .modules.catalog import router as catalog_router
from .modules.catalog import service as catalog_service
from .modules.connector import service as connector_service
from .modules.notifications import service as notifications_service
from .modules.notify import service as notify_service
from .modules.orders import hooks as order_hooks
from .modules.orders import router as orders_router
from .modules.orders import subscribers as orders_subscribers
from .modules.orders.sweep import payment_expiry_sweep_loop
from .modules.payments import router as payments_router
from .modules.printing import admin_router as printing_admin_router
from .modules.printing import router as printing_router
from .modules.printing import service as printing_service
from .modules.printing.sweep import retention_sweep_loop
from .modules.store import router as store_router
from .modules.topups import admin_router as topups_admin_router
from .modules.topups import router as topups_router
from .modules.topups import service as topups_service
from .seed import seed_all

logger = logging.getLogger("commerce.main")

API_PREFIX = "/api/v1"

_background_tasks: list[asyncio.Task] = []


def wire_modules() -> None:
    """Modules register their event-bus subscriptions and orders hooks here,
    instead of importing each other's internals directly. Idempotent: safe to
    call more than once (tests and lifespan both call it)."""
    order_hooks.clear()
    bus.clear()
    notifications_service.wire()
    orders_subscribers.wire()
    catalog_service.wire()
    topups_service.wire()
    printing_service.wire()
    bemovil_service.wire()
    agent_dispatcher.wire()
    admin_hub.wire()
    connector_service.wire()
    notify_service.wire()
    bonus_service.wire()


@asynccontextmanager
async def lifespan(app: FastAPI):
    wire_modules()
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_all(session)

    if settings.enable_background_sweeps:
        _background_tasks.append(asyncio.create_task(payment_expiry_sweep_loop()))
        _background_tasks.append(asyncio.create_task(retention_sweep_loop()))
        _background_tasks.append(asyncio.create_task(agent_dispatcher.resend_unacked_loop()))
        _background_tasks.append(asyncio.create_task(notify_service.outbox_loop()))

    yield

    for task in _background_tasks:
        task.cancel()
    for task in _background_tasks:
        try:
            await task
        except asyncio.CancelledError:
            pass
    _background_tasks.clear()
    bus.clear()
    await engine.dispose()


app = FastAPI(
    title="Elite Intel Commerce Service",
    description="Top-ups, printing and catalog orders, with a real-time agent channel.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)


async def _health() -> dict:
    return {"status": "ok", "db": "ok", "agent_online": agent_hub_instance.is_online()}


@app.get("/health", tags=["ops"])
async def health_root():
    return await _health()


@app.get(f"{API_PREFIX}/health", tags=["ops"])
async def health_api():
    return await _health()


# HTTP routers under /api/v1
app.include_router(auth_router.router, prefix=API_PREFIX)
app.include_router(store_router.router, prefix=API_PREFIX)
app.include_router(orders_router.router, prefix=API_PREFIX)
app.include_router(topups_router.router, prefix=API_PREFIX)
app.include_router(topups_admin_router.router, prefix=API_PREFIX)
app.include_router(printing_router.router, prefix=API_PREFIX)
app.include_router(printing_router.rates_router, prefix=API_PREFIX)
app.include_router(printing_admin_router.router, prefix=API_PREFIX)
app.include_router(catalog_router.router, prefix=API_PREFIX)
app.include_router(catalog_admin_router.router, prefix=API_PREFIX)
app.include_router(catalog_admin_router.categories_router, prefix=API_PREFIX)
app.include_router(payments_router.router, prefix=API_PREFIX)
app.include_router(admin_router.router, prefix=API_PREFIX)
app.include_router(admin_insights_router.router, prefix=API_PREFIX)
app.include_router(bemovil_router.router, prefix=API_PREFIX)
app.include_router(analytics_router.router, prefix=API_PREFIX)
app.include_router(bonus_router.router, prefix=API_PREFIX)
app.include_router(agent_router.files_router, prefix=API_PREFIX)

# WebSocket endpoints at the root, proxied directly by nginx.
app.include_router(agent_router.ws_router)
app.include_router(admin_router.ws_router)
