"""Clear the test activity before real-time trials, keeping everything the store set up.

Deleted: orders and everything hanging from them (events, items, top-up details, print files,
payments, customer and staff notifications, WhatsApp/SMS outbox), uploaded print files,
WhatsApp print requests, stock alerts, visits and their page views and events, customer
accounts with their sessions and codes, and the agent's processed results.

Kept: catalog, operators and plans, print rates, staff accounts (and their sessions), the
agent device, site content (Conócenos text, photo, video, payment QR) and the WhatsApp link.
Product stock goes back to the seed values, since test orders lowered it.

Run inside the commerce container, after a database backup:
    python -m commerce.maintenance reset-test-data --yes
"""

import asyncio
import json
import shutil
import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from .config import settings
from .db import AsyncSessionLocal

# Children before parents, so it works without cascades (SQLite in tests, Postgres in prod).
ACTIVITY_TABLES = (
    "bonuses",
    "order_events",
    "order_items",
    "topup_details",
    "print_files",
    "bemovil_requests",
    "payments",
    "notifications",
    "staff_notifications",
    "outbound_messages",
    "orders",
    "print_uploads",
    "whatsapp_print_intents",
    "webhook_events",
    "stock_alerts",
    "agent_processed_results",
    "page_views",
    "analytics_events",
    "visits",
    "otp_codes",
)


async def reset_test_data(session: AsyncSession) -> dict[str, int]:
    """Delete the test activity in one transaction. Returns rows deleted per table."""
    existing = set(
        (
            await session.execute(
                text("select table_name from information_schema.tables")
                if session.bind.dialect.name == "postgresql"
                else text("select name from sqlite_master where type = 'table'")
            )
        ).scalars()
    )
    deleted: dict[str, int] = {}
    for table in ACTIVITY_TABLES:
        if table in existing:
            result = await session.execute(text(f"delete from {table}"))  # noqa: S608 - fixed names
            deleted[table] = result.rowcount or 0

    customers = "select id from users where role not in ('admin', 'operator')"
    result = await session.execute(
        text(f"delete from auth_sessions where user_id in ({customers})")
    )
    deleted["auth_sessions (clientes)"] = result.rowcount or 0
    result = await session.execute(
        text("delete from users where role not in ('admin', 'operator')")
    )
    deleted["users (clientes)"] = result.rowcount or 0

    deleted["products (stock restaurado)"] = await _restore_stock(session)
    await session.commit()
    _clear_print_files()
    return deleted


async def _restore_stock(session: AsyncSession) -> int:
    path = Path(settings.seed_catalog_file)
    if not path.is_file():
        return 0
    restored = 0
    for product in json.loads(path.read_text(encoding="utf-8")).get("products", []):
        result = await session.execute(
            text("update products set stock = :stock where sku = :sku"),
            {"stock": product.get("stock"), "sku": product["sku"]},
        )
        restored += result.rowcount or 0
    return restored


def _clear_print_files() -> None:
    """Uploaded print files live next to the media folder; the media (QR, photo) stays."""
    folder = Path(settings.upload_dir)
    media = Path(settings.media_dir).resolve()
    if not folder.is_dir():
        return
    for entry in folder.iterdir():
        if entry.resolve() == media:
            continue
        if entry.is_dir():
            shutil.rmtree(entry)
        else:
            entry.unlink()


async def _main() -> None:
    async with AsyncSessionLocal() as session:
        deleted = await reset_test_data(session)
    for table, count in deleted.items():
        print(f"{table}: {count}")


if __name__ == "__main__":
    if sys.argv[1:] != ["reset-test-data", "--yes"]:
        sys.exit(
            "usage: python -m commerce.maintenance reset-test-data --yes  (back up the DB first)"
        )
    asyncio.run(_main())
