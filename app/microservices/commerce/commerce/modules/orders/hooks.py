"""Pre-commit hook registry so other modules can react to a transition inside
the same DB transaction without `orders` importing their routers or models.

Modules register hooks in their `wire()` function at app start-up.
"""

from collections import defaultdict
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING

from sqlalchemy.ext.asyncio import AsyncSession

if TYPE_CHECKING:
    from .models import Order

PreCommitHook = Callable[[AsyncSession, "Order"], Awaitable[None]]

_hooks: dict[str, list[PreCommitHook]] = defaultdict(list)


def on_enter(status: str, hook: PreCommitHook) -> None:
    _hooks[status].append(hook)


def clear() -> None:
    _hooks.clear()


async def run_hooks(status: str, session: AsyncSession, order: "Order") -> None:
    for hook in _hooks.get(status, ()):
        await hook(session, order)
