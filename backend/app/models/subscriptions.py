from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class SubscriptionPlan(BaseModel):
    code: Literal["free", "premium"]
    duration_days: int | None
    requires_payment: Literal[False] = False


class Subscription(BaseModel):
    plan: Literal["free", "premium"]
    expires_at: datetime | None = None
