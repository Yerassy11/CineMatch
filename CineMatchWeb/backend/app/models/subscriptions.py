from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel
from .common import Input


PaidPlan = Literal["premium", "premium_yearly"]


class SubscriptionPlan(BaseModel):
    code: Literal["free", "premium", "premium_yearly"]
    name: str
    description: str
    duration_days: int | None
    amount_kzt: int
    requires_payment: bool
    is_demo: Literal[True] = True


class Subscription(BaseModel):
    plan: Literal["free", "premium"]
    expires_at: datetime | None = None
    billing_plan: PaidPlan | None = None


class CheckoutRequest(Input):
    plan_code: PaidPlan


class Checkout(BaseModel):
    id: UUID
    plan_code: PaidPlan
    amount_kzt: int
    duration_days: int
    status: Literal["pending", "paid", "cancelled", "expired"]
    expires_at: datetime
    subscription_expires_at: datetime | None
    payment_url: str
    is_demo: Literal[True] = True
