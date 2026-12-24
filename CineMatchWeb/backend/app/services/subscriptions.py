from datetime import datetime
from uuid import UUID, uuid4

from psycopg.rows import DictRow

from ..core.localization import ApiError
from ..db.connection import AsyncDb
from ..models.common import Language
from ..models.subscriptions import Checkout, PaidPlan, Subscription, SubscriptionPlan


PLAN_PRICES = {"free": (0, None), "premium": (1990, 30), "premium_yearly": (19900, 365)}
PLAN_COPY = {
    "ru": (
        ("Бесплатный", "Доступ к бесплатным фрагментам."),
        ("Премиум на месяц", "Доступ ко всем фрагментам на 30 дней."),
        ("Премиум на год", "Доступ ко всем фрагментам на 365 дней."),
    ),
    "kk": (
        ("Тегін", "Тегін үзінділерді көруге болады."),
        ("Бір айлық Премиум", "Барлық үзінділерді 30 күн көруге болады."),
        ("Бір жылдық Премиум", "Барлық үзінділерді 365 күн көруге болады."),
    ),
    "en": (
        ("Free", "Watch free clips."),
        ("Monthly Premium", "Watch all clips for 30 days."),
        ("Yearly Premium", "Watch all clips for 365 days."),
    ),
}


def subscription_plans(lang: Language) -> list[SubscriptionPlan]:
    return [
        SubscriptionPlan(
            code=code, name=name, description=description,
            amount_kzt=amount, duration_days=duration, requires_payment=amount > 0,
        )
        for (code, (amount, duration)), (name, description) in zip(PLAN_PRICES.items(), PLAN_COPY[lang], strict=True)
    ]


async def active_subscription(db: AsyncDb, user_id: int) -> Subscription:
    row = await (await db.execute(
        """SELECT active_until, billing_plan FROM subscriptions
        WHERE user_id = %s AND active_until > CURRENT_TIMESTAMP""",
        (user_id,),
    )).fetchone()
    if row is None:
        return Subscription(plan="free")
    return Subscription(plan="premium", expires_at=row["active_until"], billing_plan=row["billing_plan"])


async def premium_expiration(db: AsyncDb, user_id: int) -> datetime | None:
    return (await active_subscription(db, user_id)).expires_at


def checkout_response(row: DictRow) -> Checkout:
    fields = dict(row)
    if fields["expired"] and fields["status"] == "pending":
        fields["status"] = "expired"
    return Checkout(**fields, payment_url=f"/payment/{row['id']}")


async def start_checkout(db: AsyncDb, user_id: int, plan_code: PaidPlan) -> Checkout:
    amount, duration = PLAN_PRICES[plan_code]
    # Serialize repeated clicks for one account before looking up a reusable checkout.
    await db.execute("SELECT id FROM users WHERE id = %s FOR NO KEY UPDATE", (user_id,))
    cursor = await db.execute(
        """SELECT *, FALSE AS expired FROM subscription_checkouts
        WHERE user_id = %s AND plan_code = %s AND status = 'pending' AND expires_at > clock_timestamp()
        ORDER BY expires_at DESC LIMIT 1""",
        (user_id, plan_code),
    )
    row = await cursor.fetchone()
    if row is None:
        cursor = await db.execute(
            """INSERT INTO subscription_checkouts (id, user_id, plan_code, amount_kzt, duration_days, expires_at)
            VALUES (%s, %s, %s, %s, %s, clock_timestamp() + INTERVAL '15 minutes')
            RETURNING *, FALSE AS expired""",
            (uuid4(), user_id, plan_code, amount, duration),
        )
        row = await cursor.fetchone()
    await db.commit()
    return checkout_response(row)


async def get_checkout(db: AsyncDb, user_id: int, checkout_id: UUID, *, lock: bool = False) -> DictRow:
    query = """SELECT *, expires_at <= clock_timestamp() AS expired
        FROM subscription_checkouts WHERE id = %s AND user_id = %s"""
    cursor = await db.execute(query + (" FOR UPDATE" if lock else ""), (checkout_id, user_id))
    row = await cursor.fetchone()
    if row is None:
        raise ApiError(404, "checkout_not_found")
    return row


async def confirm_checkout(db: AsyncDb, user_id: int, checkout_id: UUID) -> Checkout:
    row = await get_checkout(db, user_id, checkout_id, lock=True)
    if row["status"] == "paid":
        return checkout_response(row)
    if row["status"] != "pending" or row["expired"]:
        raise ApiError(409, "checkout_closed")

    cursor = await db.execute(
        """INSERT INTO subscriptions (user_id, billing_plan, active_until)
        VALUES (%(user_id)s, %(plan_code)s, CURRENT_TIMESTAMP + make_interval(days => %(duration)s))
        ON CONFLICT (user_id) DO UPDATE SET
            billing_plan = EXCLUDED.billing_plan,
            active_until = GREATEST(subscriptions.active_until, CURRENT_TIMESTAMP)
                + make_interval(days => %(duration)s)
        RETURNING active_until""",
        {"user_id": user_id, "plan_code": row["plan_code"], "duration": row["duration_days"]},
    )
    subscription = await cursor.fetchone()
    cursor = await db.execute(
        """UPDATE subscription_checkouts SET status = 'paid', subscription_expires_at = %s
        WHERE id = %s RETURNING *, FALSE AS expired""",
        (subscription["active_until"], checkout_id),
    )
    saved = await cursor.fetchone()
    await db.commit()
    return checkout_response(saved)


async def cancel_checkout(db: AsyncDb, user_id: int, checkout_id: UUID) -> Checkout:
    row = await get_checkout(db, user_id, checkout_id, lock=True)
    if row["status"] == "cancelled":
        return checkout_response(row)
    if row["status"] != "pending" or row["expired"]:
        raise ApiError(409, "checkout_closed")
    cursor = await db.execute(
        """UPDATE subscription_checkouts SET status = 'cancelled' WHERE id = %s
        RETURNING *, FALSE AS expired""",
        (checkout_id,),
    )
    saved = await cursor.fetchone()
    await db.commit()
    return checkout_response(saved)
