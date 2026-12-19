from datetime import datetime

from psycopg import Connection
from psycopg.rows import DictRow


PREMIUM_DURATION_DAYS = 30


def premium_expiration(db: Connection[DictRow], user_id: int) -> datetime | None:
    row = db.execute(
        """SELECT active_until FROM subscriptions
        WHERE user_id = %s AND active_until > CURRENT_TIMESTAMP""",
        (user_id,),
    ).fetchone()
    return row["active_until"] if row else None
