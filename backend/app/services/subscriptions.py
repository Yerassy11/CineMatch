from datetime import datetime

from ..db.connection import AsyncDb


PREMIUM_DURATION_DAYS = 30


async def premium_expiration(db: AsyncDb, user_id: int) -> datetime | None:
    row = await (await db.execute(
        """SELECT active_until FROM subscriptions
        WHERE user_id = %s AND active_until > CURRENT_TIMESTAMP""",
        (user_id,),
    )).fetchone()
    return row["active_until"] if row else None
