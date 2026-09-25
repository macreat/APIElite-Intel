import asyncio
import logging

from ...config import settings
from ...db import AsyncSessionLocal
from .service import purge_expired_uploads

logger = logging.getLogger("commerce.printing.sweep")


async def retention_sweep_loop() -> None:
    while True:
        try:
            async with AsyncSessionLocal() as session:
                await purge_expired_uploads(session, settings.retention_days)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("file retention sweep failed")
        await asyncio.sleep(settings.file_retention_sweep_interval_s)
