from datetime import datetime

from pydantic import BaseModel


class BonusOut(BaseModel):
    code: str
    percent: int
    services: list[str]
    expires_at: datetime
    # active | used | expired
    status: str
