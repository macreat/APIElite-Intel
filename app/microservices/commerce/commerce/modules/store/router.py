from fastapi import APIRouter
from pydantic import BaseModel

from ...config import settings

router = APIRouter(prefix="/store", tags=["store"])


class StoreContact(BaseModel):
    whatsapp: str | None = None


@router.get("/contact", response_model=StoreContact)
async def store_contact() -> StoreContact:
    """Public contact channels. `whatsapp` is null when the store has not configured one."""
    return StoreContact(whatsapp=settings.store_whatsapp)
