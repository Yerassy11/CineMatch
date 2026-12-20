from typing import Literal

from fastapi import APIRouter
from psycopg.errors import ForeignKeyViolation

from ..core.localization import ApiError
from ..core.rate_limit import consume_limit
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.friends import FriendRequest, FriendRequestEntry, FriendRequestInput, PublicUser
from .parameters import Offset, PageSize, PathId


router = APIRouter(tags=["Friends"])


@router.get("/users/{user_id}")
async def find_user(user_id: PathId, user: CurrentUser, db: Db) -> PublicUser:
    cursor = await db.execute("SELECT id, display_name FROM users WHERE id = %s", (user_id,))
    found = await cursor.fetchone()
    if found is None:
        raise ApiError(404, "user_not_found")
    return PublicUser.model_validate(found)


@router.post("/me/friend-requests")
async def send_request(data: FriendRequestInput, user: CurrentUser, db: Db) -> FriendRequest:
    sender_id = user["id"]
    if sender_id == data.user_id:
        raise ApiError(422, "friend_request_self")
    await consume_limit(db, "friend_requests", str(sender_id), maximum=30, seconds=3600)
    try:
        cursor = await db.execute(
            """INSERT INTO friend_requests (sender_id, recipient_id)
            VALUES (%s, %s)
            ON CONFLICT (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id))
            DO UPDATE SET sender_id = EXCLUDED.sender_id
            WHERE friend_requests.sender_id = EXCLUDED.sender_id AND friend_requests.accepted_at IS NULL
            RETURNING id, sender_id, recipient_id, created_at, 'pending' AS status""",
            (sender_id, data.user_id),
        )
    except ForeignKeyViolation as error:
        raise ApiError(404, "user_not_found") from error
    row = await cursor.fetchone()
    if row is None:
        raise ApiError(409, "friend_request_exists")
    await db.execute(
        """INSERT INTO notifications (recipient_id, actor_id, friend_request_id, kind)
        VALUES (%s, %s, %s, 'friend_request')
        ON CONFLICT (friend_request_id, kind) DO NOTHING""",
        (data.user_id, sender_id, row["id"]),
    )
    await db.commit()
    return FriendRequest.model_validate(row)


@router.get("/me/friend-requests")
async def friend_requests(
    user: CurrentUser, db: Db, direction: Literal["incoming", "outgoing"] = "incoming",
    limit: PageSize = 30, offset: Offset = 0,
) -> list[FriendRequestEntry]:
    owner, other = ("recipient_id", "sender_id") if direction == "incoming" else ("sender_id", "recipient_id")
    cursor = await db.execute(
        f"""SELECT r.id, r.sender_id, r.recipient_id, r.created_at, 'pending' AS status,
            jsonb_build_object('id', u.id, 'display_name', u.display_name) AS other_user
        FROM friend_requests AS r JOIN users AS u ON u.id = r.{other}
        WHERE r.{owner} = %s AND r.accepted_at IS NULL
        ORDER BY r.id DESC LIMIT %s OFFSET %s""",
        (user["id"], limit, offset),
    )
    return [FriendRequestEntry.model_validate(row) async for row in cursor]


@router.put("/me/friend-requests/{request_id}/accept")
async def accept_request(request_id: PathId, user: CurrentUser, db: Db) -> FriendRequest:
    cursor = await db.execute(
        """UPDATE friend_requests SET accepted_at = COALESCE(accepted_at, CURRENT_TIMESTAMP)
        WHERE id = %s AND recipient_id = %s
        RETURNING id, sender_id, recipient_id, created_at, 'accepted' AS status""",
        (request_id, user["id"]),
    )
    row = await cursor.fetchone()
    if row is None:
        raise ApiError(404, "friend_request_not_found")
    await db.execute(
        """UPDATE notifications SET read_at = CURRENT_TIMESTAMP
        WHERE friend_request_id = %s AND kind = 'friend_request' AND read_at IS NULL""",
        (row["id"],),
    )
    await db.execute(
        """INSERT INTO notifications (recipient_id, actor_id, friend_request_id, kind)
        VALUES (%s, %s, %s, 'friend_accepted')
        ON CONFLICT (friend_request_id, kind) DO NOTHING""",
        (row["sender_id"], user["id"], row["id"]),
    )
    await db.commit()
    return FriendRequest.model_validate(row)


@router.delete("/me/friend-requests/{request_id}", status_code=204)
async def drop_request(request_id: PathId, user: CurrentUser, db: Db) -> None:
    result = await db.execute(
        """DELETE FROM friend_requests WHERE id = %s AND accepted_at IS NULL
        AND %s IN (sender_id, recipient_id)""",
        (request_id, user["id"]),
    )
    if not result.rowcount:
        raise ApiError(404, "friend_request_not_found")
    await db.commit()


@router.get("/me/friends")
async def friends(user: CurrentUser, db: Db, limit: PageSize = 30, offset: Offset = 0) -> list[PublicUser]:
    cursor = await db.execute(
        """SELECT u.id, u.display_name FROM friend_requests AS r
        JOIN users AS u ON u.id = CASE WHEN r.sender_id = %(user_id)s THEN r.recipient_id ELSE r.sender_id END
        WHERE %(user_id)s IN (r.sender_id, r.recipient_id) AND r.accepted_at IS NOT NULL
        ORDER BY r.accepted_at DESC, r.id DESC LIMIT %(limit)s OFFSET %(offset)s""",
        {"user_id": user["id"], "limit": limit, "offset": offset},
    )
    return [PublicUser.model_validate(row) async for row in cursor]


@router.delete("/me/friends/{user_id}", status_code=204)
async def remove_friend(user_id: PathId, user: CurrentUser, db: Db) -> None:
    first, second = sorted((user_id, user["id"]))
    result = await db.execute(
        """DELETE FROM friend_requests WHERE accepted_at IS NOT NULL
        AND LEAST(sender_id, recipient_id) = %s AND GREATEST(sender_id, recipient_id) = %s""",
        (first, second),
    )
    if not result.rowcount:
        raise ApiError(404, "friend_not_found")
    await db.commit()
