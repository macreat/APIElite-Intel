import asyncio
import logging

from ...config import settings
from ...db import AsyncSessionLocal
from .service import expire_stale_payments

logger = logging.getLogger("commerce.orders.sweep")


async def payment_expiry_sweep_loop() -> None:
    while True:
        try:
            async with AsyncSessionLocal() as session:
                await expire_stale_payments(session, settings.payment_expiry_minutes)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("payment expiry sweep failed")
        await asyncio.sleep(settings.payment_expiry_sweep_interval_s)
