from fastapi import APIRouter

from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.subscriptions import Subscription, SubscriptionPlan
from ..services.subscriptions import PREMIUM_DURATION_DAYS, premium_expiration


router = APIRouter(tags=["Subscriptions"])


@router.get("/subscriptions/plans")
async def plans() -> list[SubscriptionPlan]:
    return [
        SubscriptionPlan(code="free", duration_days=None),
        SubscriptionPlan(code="premium", duration_days=PREMIUM_DURATION_DAYS),
    ]


@router.get("/me/subscription")
async def subscription(user: CurrentUser, db: Db) -> Subscription:
    expires_at = await premium_expiration(db, user["id"])
    return Subscription(plan="premium", expires_at=expires_at) if expires_at else Subscription(plan="free")


@router.put("/me/subscription")
async def activate_subscription(user: CurrentUser, db: Db) -> Subscription:
    row = await (await db.execute(
        """INSERT INTO subscriptions (user_id, active_until)
        VALUES (%s, CURRENT_TIMESTAMP + make_interval(days => %s))
        ON CONFLICT (user_id) DO UPDATE SET active_until = CASE
            WHEN subscriptions.active_until > CURRENT_TIMESTAMP THEN subscriptions.active_until
            ELSE excluded.active_until
        END
        RETURNING active_until""",
        (user["id"], PREMIUM_DURATION_DAYS),
    )).fetchone()
    await db.commit()
    return Subscription(plan="premium", expires_at=row["active_until"])


@router.delete("/me/subscription")
async def cancel_subscription(user: CurrentUser, db: Db) -> Subscription:
    await db.execute("DELETE FROM subscriptions WHERE user_id = %s", (user["id"],))
    await db.commit()
    return Subscription(plan="free")
