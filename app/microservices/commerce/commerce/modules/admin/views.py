"""What staff see for an order: the public fields plus the service payload.

The payload is the same one the agent receives, so the console and the shop PC
always describe an order identically.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from ..agent import payloads
from ..orders.models import Order
from ..orders.schemas import OrderOut


async def staff_order(session: AsyncSession, order: Order) -> dict:
    view = OrderOut.model_validate(order).model_dump(mode="json")
    view["payload"] = await payloads.build(session, order)
    return view
