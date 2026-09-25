"""Posts completed orders to the existing Elite Intel transactions API.

Disabled by default (`ELITE_CONNECTOR_URL` empty). Runs in a background task
with retry/backoff and never raises into the order flow.
"""

import asyncio
import logging

import httpx

from ...bus import bus
from ...config import settings

logger = logging.getLogger("commerce.connector")

CATEGORY_BY_SERVICE = {
    "topup": lambda: settings.elite_category_topup,
    "print": lambda: settings.elite_category_print,
    "catalog": lambda: settings.elite_category_catalog,
}

MAX_RETRIES = 3


async def _post_with_retry(payload: dict) -> None:
    if not settings.elite_connector_url:
        return
    headers = {}
    if settings.elite_connector_token:
        headers["Authorization"] = f"Bearer {settings.elite_connector_token}"

    delay = 1.0
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(
                    f"{settings.elite_connector_url}/api/v1/transactions",
                    json=payload,
                    headers=headers,
                )
                response.raise_for_status()
            return
        except Exception:
            logger.warning("elite connector post failed (attempt %s/%s)", attempt, MAX_RETRIES)
            if attempt == MAX_RETRIES:
                logger.exception("elite connector post exhausted retries")
                return
            await asyncio.sleep(delay)
            delay *= 2


async def _on_status_changed(payload: dict) -> None:
    if not settings.elite_connector_url:
        return
    order = payload["order"]
    if payload["to_status"] not in ("COMPLETED", "DELIVERED"):
        return

    category_fn = CATEGORY_BY_SERVICE.get(order.service)
    category_id = category_fn() if category_fn else settings.elite_category_topup

    body = {
        "type": "INCOME",
        "category_id": category_id,
        "amount": order.amount_cop,
        "quantity": 1,
        "notes": f"order {order.id}",
    }
    asyncio.create_task(_post_with_retry(body))


def wire() -> None:
    bus.subscribe("order.status_changed", _on_status_changed)
