from time import time

from ..db.connection import AsyncDb
from .localization import ApiError


async def consume_limit(
    db: AsyncDb, scope: str, subject: str, *, maximum: int, seconds: int,
) -> None:
    now = int(time())
    # PostgreSQL serializes concurrent increments for the same key.
    row = await (await db.execute(
        """INSERT INTO request_limits (scope, subject, expires_at, hits)
        VALUES (%(scope)s, %(subject)s, %(expiry)s, 1)
        ON CONFLICT (scope, subject) DO UPDATE SET
            expires_at = CASE WHEN request_limits.expires_at <= %(now)s
                THEN excluded.expires_at ELSE request_limits.expires_at END,
            hits = CASE WHEN request_limits.expires_at <= %(now)s
                THEN 1 ELSE request_limits.hits + 1 END
        WHERE request_limits.expires_at <= %(now)s OR request_limits.hits < %(maximum)s
        RETURNING hits""",
        {"scope": scope, "subject": subject, "expiry": now + seconds, "now": now, "maximum": maximum},
    )).fetchone()
    if row is None:
        limit = await (await db.execute(
            "SELECT expires_at FROM request_limits WHERE scope = %s AND subject = %s",
            (scope, subject),
        )).fetchone()
        await db.commit()
        raise ApiError(429, "rate_limited", retry_after=max(1, limit["expires_at"] - now))
    await db.commit()
