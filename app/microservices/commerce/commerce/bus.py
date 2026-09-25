"""In-process event bus using SPEC event names.

Handlers are registered at wiring time (see main.wire_modules) and run after
the publishing transaction has committed. A failing handler is logged and
never propagates: publishing an event must never break the caller's flow.
"""

import asyncio
import logging
from collections import defaultdict
from collections.abc import Awaitable, Callable
from typing import Any

logger = logging.getLogger("commerce.bus")

Handler = Callable[[dict[str, Any]], Awaitable[None]]


class EventBus:
    def __init__(self) -> None:
        self._handlers: dict[str, list[Handler]] = defaultdict(list)

    def subscribe(self, name: str, handler: Handler) -> None:
        self._handlers[name].append(handler)

    def clear(self) -> None:
        self._handlers.clear()

    async def publish(self, name: str, payload: dict[str, Any]) -> None:
        handlers = list(self._handlers.get(name, ()))
        if not handlers:
            return
        results = await asyncio.gather(
            *(handler(payload) for handler in handlers), return_exceptions=True
        )
        for result in results:
            if isinstance(result, Exception):
                logger.exception("event handler failed for %s", name, exc_info=result)


bus = EventBus()
