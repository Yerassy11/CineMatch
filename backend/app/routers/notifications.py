from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query
from pydantic import BaseModel

from ..core.localization import ApiError
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.common import MAX_DB_INTEGER
from .parameters import PageSize, PathId


router = APIRouter(prefix="/me/notifications", tags=["Notifications"])
BeforeId = Annotated[int | None, Query(gt=0, le=MAX_DB_INTEGER)]


class Notification(BaseModel):
    id: int
    kind: Literal["friend_request", "friend_accepted", "room_invite"]
    actor_name: str
    created_at: datetime
    read_at: datetime | None
    resolved: bool
    room_id: UUID | None = None


@router.get("", response_model=list[Notification])
async def notifications(user: CurrentUser, db: Db, limit: PageSize = 20, before: BeforeId = None) -> list[dict]:
    cursor = await db.execute(
        """SELECT n.id, n.kind, u.display_name AS actor_name, n.created_at, n.read_at, n.room_id,
                  (r.accepted_at IS NOT NULL OR COALESCE(w.guest_id = n.recipient_id, FALSE)) AS resolved
        FROM notifications AS n JOIN users AS u ON u.id = n.actor_id
        LEFT JOIN friend_requests AS r ON r.id = n.friend_request_id
        LEFT JOIN watch_rooms AS w ON w.id = n.room_id
        WHERE n.recipient_id = %(user_id)s AND (%(before)s::bigint IS NULL OR n.id < %(before)s::bigint)
          AND (n.room_id IS NULL OR w.expires_at > CURRENT_TIMESTAMP)
        ORDER BY n.id DESC LIMIT %(limit)s""",
        {"user_id": user["id"], "before": before, "limit": limit},
    )
    return await cursor.fetchall()


@router.get("/unread")
async def unread_notifications(user: CurrentUser, db: Db) -> dict[str, int]:
    return await (await db.execute(
        """SELECT count(*) AS count FROM notifications AS n
        LEFT JOIN watch_rooms AS w ON w.id = n.room_id
        WHERE n.recipient_id = %s AND n.read_at IS NULL
          AND (n.room_id IS NULL OR w.expires_at > CURRENT_TIMESTAMP)""",
        (user["id"],),
    )).fetchone()


@router.put("/read-all", status_code=204)
async def mark_all_read(user: CurrentUser, db: Db) -> None:
    await db.execute(
        "UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = %s AND read_at IS NULL",
        (user["id"],),
    )
    await db.commit()


@router.put("/{notification_id}/read", status_code=204)
async def mark_read(notification_id: PathId, user: CurrentUser, db: Db) -> None:
    row = await db.execute(
        """UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
        WHERE id = %s AND recipient_id = %s""",
        (notification_id, user["id"]),
    )
    if not row.rowcount:
        raise ApiError(404, "notification_not_found")
    await db.commit()
