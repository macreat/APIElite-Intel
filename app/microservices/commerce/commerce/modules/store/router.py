from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from ...config import settings
from ...db import get_session
from ..payments.service import transfer_details
from ..site import service as site_service

router = APIRouter(prefix="/store", tags=["store"])


class StoreContact(BaseModel):
    whatsapp: str | None = None


@router.get("/contact", response_model=StoreContact)
async def store_contact() -> StoreContact:
    """Public contact channels. `whatsapp` is null when the store has not configured one."""
    return StoreContact(whatsapp=settings.store_whatsapp)


@router.get("/info")
async def store_info(session: AsyncSession = Depends(get_session)) -> dict:
    """Everything the storefront shows about the shop: contact, location, hours, how to pay by
    transfer and the "Conócenos" content."""
    return {
        "whatsapp": settings.store_whatsapp,
        "address": settings.store_address,
        "hours": settings.store_hours,
        "maps_query": settings.store_maps_query,
        "references": settings.store_references,
        "location": {"lat": settings.store_lat, "lng": settings.store_lng},
        "maps_url": settings.store_maps_url,
        "review_url": settings.store_review_url,
        "transfer": transfer_details(),
        "about": await site_service.about(session),
    }


@router.get("/media/{name}")
async def media(name: str):
    path, content_type = site_service.media_path(name)
    # Versioned URLs (?v=) change on every upload, so the file can be cached for long.
    return FileResponse(
        path, media_type=content_type, headers={"Cache-Control": "public, max-age=604800"}
    )
