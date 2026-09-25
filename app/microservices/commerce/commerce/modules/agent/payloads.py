"""Registry of per-service `order.dispatch` payload builders.

Each owning module (topups, printing, catalog) registers its builder in its
`wire()` function, so `agent` never imports another module's models directly.
"""

from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING

from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from ..orders.models import Order

Builder = Callable[[AsyncSession, "Order"], Awaitable[dict]]

_builders: dict[str, Builder] = {}


def register(service_name: str, builder: Builder) -> None:
    _builders[service_name] = builder


async def build(session: AsyncSession, order: "Order") -> dict:
    builder = _builders.get(order.service)
    if builder is None:
        return {}
    return await builder(session, order)


def clear() -> None:
    _builders.clear()
