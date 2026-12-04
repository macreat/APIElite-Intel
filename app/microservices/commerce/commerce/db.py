from collections.abc import AsyncGenerator
from datetime import UTC, datetime

from sqlalchemy import DateTime, event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool
from sqlalchemy.types import TypeDecorator

from .config import settings


class Base(DeclarativeBase):
    pass


class UTCDateTime(TypeDecorator):
    """Timezone-aware UTC datetimes on every backend.

    PostgreSQL keeps the offset; SQLite drops it and hands back naive values,
    which then crash comparisons against `datetime.now(UTC)`. Normalizing here
    keeps every model and query free of per-backend special cases.
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value.astimezone(UTC) if value is not None else None

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value


# SQLite (tests, local runs) gets a fresh connection per checkout: aiosqlite
# connections are bound to the event loop that opened them, and the test
# client runs the app on its own loop.
_engine_kwargs = (
    {"poolclass": NullPool}
    if settings.database_url.startswith("sqlite")
    else {"pool_pre_ping": True}
)
engine = create_async_engine(settings.database_url, future=True, **_engine_kwargs)

if settings.database_url.startswith("sqlite"):
    # SQLite ignores foreign keys unless asked; enforce them so tests fail on the same
    # insert-ordering mistakes PostgreSQL rejects in production.
    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> None:
    from .migrations import upgrade

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await upgrade(conn)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
