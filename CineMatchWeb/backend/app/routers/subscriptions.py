from uuid import UUID

from fastapi import APIRouter

from ..core.localization import Locale
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.subscriptions import Checkout, CheckoutRequest, Subscription, SubscriptionPlan
from ..services.subscriptions import (
    active_subscription, cancel_checkout, checkout_response, confirm_checkout, get_checkout,
    start_checkout, subscription_plans,
)


router = APIRouter(tags=["Subscriptions"])


@router.get("/subscriptions/plans")
async def plans(lang: Locale) -> list[SubscriptionPlan]:
    return subscription_plans(lang)


@router.get("/me/subscription")
async def subscription(user: CurrentUser, db: Db) -> Subscription:
    return await active_subscription(db, user["id"])


@router.put("/me/subscription", deprecated=True)
async def start_monthly_checkout(user: CurrentUser, db: Db) -> Checkout:
    return await start_checkout(db, user["id"], "premium")


@router.post("/me/subscription/checkouts")
async def create_checkout(data: CheckoutRequest, user: CurrentUser, db: Db) -> Checkout:
    return await start_checkout(db, user["id"], data.plan_code)


@router.get("/me/subscription/checkouts/{checkout_id}")
async def payment_details(checkout_id: UUID, user: CurrentUser, db: Db) -> Checkout:
    return checkout_response(await get_checkout(db, user["id"], checkout_id))


@router.post("/me/subscription/checkouts/{checkout_id}/confirm")
async def confirm_payment(checkout_id: UUID, user: CurrentUser, db: Db) -> Checkout:
    return await confirm_checkout(db, user["id"], checkout_id)


@router.post("/me/subscription/checkouts/{checkout_id}/cancel")
async def cancel_payment(checkout_id: UUID, user: CurrentUser, db: Db) -> Checkout:
    return await cancel_checkout(db, user["id"], checkout_id)


@router.delete("/me/subscription")
async def cancel_subscription(user: CurrentUser, db: Db) -> Subscription:
    await db.execute("DELETE FROM subscriptions WHERE user_id = %s", (user["id"],))
    await db.commit()
    return Subscription(plan="free")
