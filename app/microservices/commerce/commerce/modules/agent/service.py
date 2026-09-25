from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from ulid import ULID

from ...config import settings
from ...security import hash_token, new_opaque_token
from .models import AgentDevice


async def create_device(
    session: AsyncSession, name: str, token: str | None = None
) -> tuple[AgentDevice, str]:
    plain = token or new_opaque_token()
    device = AgentDevice(id=str(ULID()), name=name, token_hash=hash_token(plain))
    session.add(device)
    await session.commit()
    await session.refresh(device)
    return device, plain


async def list_devices(session: AsyncSession) -> list[AgentDevice]:
    result = await session.execute(select(AgentDevice).order_by(AgentDevice.created_at.asc()))
    return list(result.scalars().all())


async def revoke_device(session: AsyncSession, device_id: str) -> AgentDevice | None:
    device = await session.get(AgentDevice, device_id)
    if device is None:
        return None
    device.revoked_at = datetime.now(UTC)
    session.add(device)
    await session.commit()
    await session.refresh(device)
    return device


async def authenticate(session: AsyncSession, token: str) -> AgentDevice | None:
    result = await session.execute(
        select(AgentDevice).where(AgentDevice.token_hash == hash_token(token))
    )
    device = result.scalar_one_or_none()
    if device is None or device.revoked_at is not None:
        return None
    return device


async def touch_last_seen(session: AsyncSession, device_id: str) -> None:
    device = await session.get(AgentDevice, device_id)
    if device is None:
        return
    device.last_seen_at = datetime.now(UTC)
    session.add(device)
    await session.commit()


async def status(session: AsyncSession, device_id: str | None) -> dict:
    device = await session.get(AgentDevice, device_id) if device_id else None
    online = False
    last_seen_at = device.last_seen_at if device else None
    if last_seen_at is not None:
        online = (datetime.now(UTC) - last_seen_at) < timedelta(
            seconds=settings.agent_offline_after_s
        )
    return {
        "online": online,
        "last_seen_at": last_seen_at,
        "device": device.name if device else None,
    }


async def bootstrap_device(session: AsyncSession) -> None:
    """Register device "PC mostrador" with AGENT_BOOTSTRAP_TOKEN if configured (dev only)."""
    if not settings.agent_bootstrap_token:
        return
    existing = await authenticate(session, settings.agent_bootstrap_token)
    if existing is not None:
        return
    await create_device(session, "PC mostrador", token=settings.agent_bootstrap_token)
