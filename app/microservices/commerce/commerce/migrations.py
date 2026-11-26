"""In-place schema upgrades for databases created by an earlier release.

`Base.metadata.create_all` creates missing tables but never alters existing
ones, so every column added to an existing table after the first production
deploy is listed here. Each statement is idempotent (`IF NOT EXISTS`, or a
type change that is a no-op when already applied) and runs at every start-up,
after `create_all`. Fresh databases already match the models, so the list only
does work on upgraded ones.

SQLite (tests, local runs) always starts from `create_all`, so upgrades only
run on PostgreSQL.
"""

import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

logger = logging.getLogger("commerce.migrations")

POSTGRES_UPGRADES: list[str] = [
    # 2026-11 stakeholder MVP: customer accounts with consent for offers and lockout.
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS accepts_offers BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS offers_consent_at TIMESTAMPTZ",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_logins INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_ip_hash VARCHAR(64)",
    # Print types: laser, normal (inkjet) and photo, and the paper for laser.
    "ALTER TABLE print_files ADD COLUMN IF NOT EXISTS print_type VARCHAR(10) "
    "NOT NULL DEFAULT 'normal'",
    "ALTER TABLE print_files ADD COLUMN IF NOT EXISTS paper VARCHAR(10) NOT NULL DEFAULT 'bond'",
    # Bemóvil packages carry fractional gigabytes (1.4 GB).
    "ALTER TABLE plans ALTER COLUMN data_gb TYPE DOUBLE PRECISION",
    "ALTER TABLE plans ADD COLUMN IF NOT EXISTS description VARCHAR(255)",
    # Bank transfers: the customer tells the store the money was sent.
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS transfer_reported_at TIMESTAMPTZ",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_confirmed_at TIMESTAMPTZ",
    # Orders from the prepayment threshold may pay a deposit up front.
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS deposit_cop INTEGER",
    # Print files sent to the store's WhatsApp as documents.
    "ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS attachment_upload_id VARCHAR(40)",
    "ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255)",
    # The shop's farewell and confirmation message, shown on the finished order.
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS closing_message VARCHAR(500)",
    # Welcome bonus: the discount an order got and the code that gave it.
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_cop INTEGER",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS bonus_code VARCHAR(20)",
    # Email in the outbox: addresses are longer than phone numbers, and emails have a subject.
    "ALTER TABLE outbound_messages ALTER COLUMN recipient TYPE VARCHAR(254)",
    "ALTER TABLE outbound_messages ADD COLUMN IF NOT EXISTS subject VARCHAR(200)",
]


async def upgrade(conn: AsyncConnection) -> None:
    if conn.dialect.name != "postgresql":
        return
    for statement in POSTGRES_UPGRADES:
        await conn.execute(text(statement))
    logger.info("schema upgrades applied (%d statements)", len(POSTGRES_UPGRADES))
