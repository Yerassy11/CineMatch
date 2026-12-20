import asyncio
from contextlib import suppress
from time import monotonic
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from psycopg.rows import DictRow
from pydantic import Field, StringConstraints, TypeAdapter, ValidationError
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError
from ..core.media import find_media
from ..core.rate_limit import consume_limit
from ..core.security import CurrentUser, session_user
from ..db.connection import AsyncDb, Db
from ..models.common import MAX_VIDEO_SECONDS, Input, RecordId
from ..services.subscriptions import premium_expiration


router = APIRouter(prefix="/rooms", tags=["Watch together"])


class RoomInput(Input):
    clip_id: RecordId


class LoginMessage(Input):
    token: Annotated[str, StringConstraints(min_length=43, max_length=43)]


class ChatMessage(Input):
    type: Literal["chat"]
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500, pattern=r"^[^\x00]+$")]


class PlaybackMessage(Input):
    type: Literal["playback"]
    position: Annotated[float, Field(ge=0, le=MAX_VIDEO_SECONDS, allow_inf_nan=False)]
    playing: bool


room_message = TypeAdapter(ChatMessage | PlaybackMessage)
room_select = """
    SELECT r.*, clips.duration_seconds, clips.filename, clips.premium_only,
           host.display_name AS host_name, guest.display_name AS guest_name,
           clock_timestamp() AS current_time
    FROM watch_rooms AS r
    JOIN clips ON clips.id = r.clip_id
    JOIN users AS host ON host.id = r.host_id
    LEFT JOIN users AS guest ON guest.id = r.guest_id
    WHERE r.id = %s AND r.expires_at > CURRENT_TIMESTAMP
"""


async def can_watch_clip(db: AsyncDb, user: DictRow, clip: DictRow) -> bool:
    return (
        not clip["premium_only"] or user["role"] == "admin"
        or await premium_expiration(db, user["id"]) is not None
    )


@router.post("", status_code=201)
async def create_room(data: RoomInput, user: CurrentUser, db: Db) -> dict[str, UUID]:
    clip = await (await db.execute(
        "SELECT id, filename, premium_only FROM clips WHERE id = %s", (data.clip_id,),
    )).fetchone()
    if clip is None:
        raise ApiError(404, "clip_not_found")
    if not await can_watch_clip(db, user, clip):
        raise ApiError(403, "premium_required")
    await run_in_threadpool(find_media, clip["filename"])
    await consume_limit(db, "watch_rooms", str(user["id"]), maximum=15, seconds=3600)
    await db.execute("DELETE FROM watch_rooms WHERE expires_at <= CURRENT_TIMESTAMP")
    room_id = uuid4()
    await db.execute(
        "INSERT INTO watch_rooms (id, clip_id, host_id) VALUES (%s, %s, %s)",
        (room_id, data.clip_id, user["id"]),
    )
    await db.commit()
    return {"id": room_id}


@router.delete("/{room_id}", status_code=204)
async def close_room(room_id: UUID, user: CurrentUser, db: Db) -> None:
    await db.execute("DELETE FROM watch_rooms WHERE id = %s AND host_id = %s", (room_id, user["id"]))
    await db.commit()


async def join_room(db: AsyncDb, room_id: UUID, user: DictRow) -> int | None:
    room = await (await db.execute(room_select + " FOR NO KEY UPDATE OF r", (room_id,))).fetchone()
    if room is None:
        return 4404
    if not await can_watch_clip(db, user, room):
        return 4403
    if user["id"] in (room["host_id"], room["guest_id"]):
        return None
    if room["guest_id"] is not None:
        return 4409
    await db.execute("UPDATE watch_rooms SET guest_id = %s WHERE id = %s", (user["id"], room_id))
    return None


def room_state(room: DictRow) -> dict:
    elapsed = (room["current_time"] - room["updated_at"]).total_seconds() if room["playing"] else 0
    position = min(room["duration_seconds"], room["position"] + max(0, elapsed))
    return {
        "clipId": room["clip_id"],
        "hostId": room["host_id"],
        "hostName": room["host_name"],
        "guestName": room["guest_name"],
        "position": position,
        "playing": room["playing"] and position < room["duration_seconds"],
    }


async def get_messages(db: AsyncDb, room_id: UUID, after: int | None) -> list[dict]:
    query = """
        SELECT m.id, m.author_id AS "authorId", u.display_name AS author, m.content AS text,
               EXTRACT(EPOCH FROM m.created_at)::bigint AS time
        FROM watch_room_messages AS m JOIN users AS u ON u.id = m.author_id
        WHERE m.room_id = %s
    """
    if after is None:
        rows = await (await db.execute(query + " ORDER BY m.id DESC LIMIT 50", (room_id,))).fetchall()
        return list(reversed(rows))
    return await (await db.execute(
        query + " AND m.id > %s ORDER BY m.id LIMIT 50", (room_id, after),
    )).fetchall()


async def post_message(db: AsyncDb, room_id: UUID, user_id: int, text: str) -> None:
    # Serialize inserts per room so clients can resume in message ID order.
    room = await (await db.execute(
        """SELECT id FROM watch_rooms WHERE id = %s AND expires_at > CURRENT_TIMESTAMP
        AND %s IN (host_id, guest_id) FOR NO KEY UPDATE""",
        (room_id, user_id),
    )).fetchone()
    if room is not None:
        await db.execute(
            "INSERT INTO watch_room_messages (room_id, author_id, content) VALUES (%s, %s, %s)",
            (room_id, user_id, text),
        )


@router.websocket("/{room_id}/live")
async def room_live(socket: WebSocket, room_id: UUID) -> None:
    origin = socket.headers.get("origin")
    host = socket.headers.get("host", "").lower()
    if origin and origin.lower() not in (f"http://{host}", f"https://{host}"):
        await socket.close(code=4403)
        return
    await socket.accept()
    pool = socket.app.state.db_pool
    reader = None
    try:
        try:
            login = LoginMessage.model_validate_json(await asyncio.wait_for(socket.receive_text(), 8))
        except (TimeoutError, ValidationError, KeyError):
            await socket.close(code=4401)
            return
        user = await session_user(pool, login.token)
        if user is None:
            await socket.close(code=4401)
            return
        async with pool.connection() as db:
            error = await join_room(db, room_id, user)
        if error:
            await socket.close(code=error)
            return

        reader = asyncio.create_task(socket.receive_text())
        state_key = last_id = None
        next_auth = next_chat = 0
        while True:
            now = monotonic()
            verify = now >= next_auth
            if verify:
                user = await session_user(pool, login.token)
                if user is None:
                    await socket.close(code=4401)
                    return
                next_auth = now + 20
            async with pool.connection() as db:
                room = await (await db.execute(room_select, (room_id,))).fetchone()
                is_member = room and user["id"] in (room["host_id"], room["guest_id"])
                has_access = is_member and (not verify or await can_watch_clip(db, user, room))
                messages = await get_messages(db, room_id, last_id) if has_access else []
            if not is_member or not has_access:
                await socket.close(code=4404 if not is_member else 4403)
                return

            state = room_state(room)
            new_key = (room["updated_at"], state["playing"], state["hostName"], state["guestName"])
            if new_key != state_key:
                await socket.send_json({"type": "state", **state})
                state_key = new_key
            if messages:
                await socket.send_json({"type": "chat", "messages": messages})
                last_id = messages[-1]["id"]
            elif last_id is None:
                last_id = 0

            done, _ = await asyncio.wait((reader,), timeout=0.6)
            if not done:
                continue
            text = reader.result()
            reader = asyncio.create_task(socket.receive_text())
            if len(text) > 4096:
                await socket.close(code=1009)
                return
            try:
                message = room_message.validate_json(text)
            except ValidationError:
                await socket.send_json({"type": "error", "code": "invalid"})
                continue
            if isinstance(message, ChatMessage):
                now = monotonic()
                if now < next_chat:
                    await socket.send_json({"type": "error", "code": "slow"})
                    continue
                next_chat = now + 0.5
                async with pool.connection() as db:
                    await post_message(db, room_id, user["id"], message.text)
            elif user["id"] == room["host_id"]:
                async with pool.connection() as db:
                    await db.execute(
                        """UPDATE watch_rooms SET position = LEAST(%s, %s), playing = %s,
                           updated_at = clock_timestamp()
                           WHERE id = %s AND host_id = %s AND expires_at > CURRENT_TIMESTAMP""",
                        (message.position, room["duration_seconds"], message.playing, room_id, user["id"]),
                    )
    except (WebSocketDisconnect, OSError, KeyError):
        return
    finally:
        if reader is not None:
            reader.cancel()
            with suppress(asyncio.CancelledError, WebSocketDisconnect, KeyError):
                await reader
