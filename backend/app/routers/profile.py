from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Request, Response
from starlette.concurrency import run_in_threadpool

from ..core.avatar import MAX_AVATAR_BYTES, normalize_avatar
from ..core.localization import ApiError, Locale
from ..core.security import CurrentUser
from ..db.connection import Db, Pool
from ..models.accounts import Profile
from ..models.profile import FeedbackEntry, FeedbackInput, MovieComment, ProfileOverview, SharedProfile
from ..services.catalog import MOVIE_SELECT, movie_summary
from .parameters import Offset, PageSize, PathId


router = APIRouter(tags=["Profile and library"])


@router.get("/profiles/{user_id}")
async def public_profile(user_id: PathId, db: Db) -> SharedProfile:
    cursor = await db.execute("SELECT id, display_name, bio, theme, avatar_version FROM users WHERE id = %s", (user_id,))
    row = await cursor.fetchone()
    if row is None:
        raise ApiError(404, "user_not_found")
    return SharedProfile.model_validate(row)


@router.get("/profiles/{user_id}/avatar/{version}", response_class=Response)
async def avatar(user_id: PathId, version: UUID, db: Db) -> Response:
    cursor = await db.execute(
        "SELECT avatar FROM users WHERE id = %s AND avatar_version = %s", (user_id, version),
    )
    row = await cursor.fetchone()
    if row is None or row["avatar"] is None:
        raise ApiError(404, "avatar_not_found")
    return Response(row["avatar"], media_type="image/jpeg", headers={
        "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff",
    })


@router.put("/me/avatar")
async def upload_avatar(request: Request, user: CurrentUser, pool: Pool) -> Profile:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_AVATAR_BYTES:
            raise ApiError(413, "avatar_too_large")
        data.extend(chunk)
    image = await run_in_threadpool(normalize_avatar, data)
    async with pool.connection() as db:
        cursor = await db.execute(
            """UPDATE users SET avatar = %s, avatar_version = %s WHERE id = %s
            RETURNING id, email, display_name, language, role, bio, theme, avatar_version""",
            (image, uuid4(), user["id"]),
        )
        row = await cursor.fetchone()
    return Profile.model_validate(row)


@router.delete("/me/avatar")
async def delete_avatar(user: CurrentUser, db: Db) -> Profile:
    cursor = await db.execute(
        """UPDATE users SET avatar = NULL, avatar_version = NULL WHERE id = %s
        RETURNING id, email, display_name, language, role, bio, theme, avatar_version""",
        (user["id"],),
    )
    row = await cursor.fetchone()
    await db.commit()
    return Profile.model_validate(row)


@router.get("/me/profile-overview")
async def overview(user: CurrentUser, db: Db) -> ProfileOverview:
    params = {"user": user["id"]}
    cursor = await db.execute(
        """SELECT
            (SELECT count(*) FROM friend_requests WHERE accepted_at IS NOT NULL
                AND %(user)s IN (sender_id, recipient_id)) AS friends,
            (SELECT count(DISTINCT clips.movie_id) FROM progress JOIN clips ON progress.clip_id = clips.id
                WHERE progress.user_id = %(user)s AND progress.position_seconds > 0) AS watched,
            (SELECT count(*) FROM watchlist WHERE user_id = %(user)s) AS watchlist""",
        params,
    )
    stats = await cursor.fetchone()
    suggested = await db.execute(
        """SELECT id, display_name FROM users AS candidate
        WHERE candidate.id <> %(user)s AND NOT EXISTS (
            SELECT 1 FROM friend_requests WHERE
                LEAST(sender_id, recipient_id) = LEAST(candidate.id, %(user)s)
                AND GREATEST(sender_id, recipient_id) = GREATEST(candidate.id, %(user)s)
        ) ORDER BY id DESC LIMIT 3""",
        params,
    )
    return ProfileOverview(**stats, suggestions=await suggested.fetchall())


@router.get("/me/feedback")
async def feedback_list(
    user: CurrentUser, db: Db, lang: Locale, section: Literal["ratings", "comments"] = "ratings",
    limit: PageSize = 30, offset: Offset = 0,
) -> list[FeedbackEntry]:
    predicate = "feedback.rating IS NOT NULL" if section == "ratings" else "feedback.comment <> ''"
    cursor = await db.execute(
        f"""SELECT catalog.*, feedback.rating, feedback.comment FROM ({MOVIE_SELECT}) AS catalog
        JOIN movie_feedback AS feedback ON feedback.movie_id = catalog.id
        WHERE feedback.user_id = %s AND {predicate}
        ORDER BY feedback.updated_at DESC, catalog.id DESC LIMIT %s OFFSET %s""",
        (user["id"], limit, offset),
    )
    return [
        FeedbackEntry(movie=movie_summary(row, lang), rating=row["rating"], comment=row["comment"])
        async for row in cursor
    ]


@router.get("/me/feedback/{movie_id}")
async def my_feedback(movie_id: PathId, user: CurrentUser, db: Db) -> FeedbackInput:
    cursor = await db.execute(
        "SELECT rating, comment FROM movie_feedback WHERE user_id = %s AND movie_id = %s",
        (user["id"], movie_id),
    )
    row = await cursor.fetchone()
    return FeedbackInput.model_validate(row) if row else FeedbackInput()


@router.put("/me/feedback/{movie_id}")
async def save_feedback(movie_id: PathId, data: FeedbackInput, user: CurrentUser, db: Db) -> FeedbackInput:
    if data.rating is None and not data.comment:
        await db.execute("DELETE FROM movie_feedback WHERE user_id = %s AND movie_id = %s", (user["id"], movie_id))
    else:
        cursor = await db.execute(
            """INSERT INTO movie_feedback (user_id, movie_id, rating, comment)
            SELECT %s, id, %s, %s FROM movies WHERE id = %s
            ON CONFLICT (user_id, movie_id) DO UPDATE SET rating = EXCLUDED.rating,
                comment = EXCLUDED.comment, updated_at = CURRENT_TIMESTAMP
            RETURNING movie_id""",
            (user["id"], data.rating, data.comment, movie_id),
        )
        if await cursor.fetchone() is None:
            raise ApiError(404, "movie_not_found")
    await db.commit()
    return data


@router.get("/movies/{movie_id}/comments")
async def movie_comments(movie_id: PathId, db: Db, limit: PageSize = 20, offset: Offset = 0) -> list[MovieComment]:
    cursor = await db.execute(
        """SELECT jsonb_build_object('id', users.id, 'display_name', users.display_name) AS author,
            feedback.comment, feedback.updated_at
        FROM movie_feedback AS feedback JOIN users ON users.id = feedback.user_id
        WHERE feedback.movie_id = %s AND feedback.comment <> ''
        ORDER BY feedback.updated_at DESC, users.id DESC LIMIT %s OFFSET %s""",
        (movie_id, limit, offset),
    )
    return [MovieComment.model_validate(row) async for row in cursor]

