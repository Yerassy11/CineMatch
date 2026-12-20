import time

from fastapi import APIRouter
from psycopg.errors import ForeignKeyViolation
from psycopg.rows import DictRow

from ..core.localization import ApiError, Locale
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.accounts import Profile, ProfileUpdate
from ..models.catalog import MovieSummary
from ..models.common import Language
from ..models.library import ProgressInput, SavedProgress
from ..services.catalog import CLIP_PREMIUM, MOVIE_SELECT, clip_summary, movie_summary
from .parameters import PathId


router = APIRouter(prefix="/me", tags=["Profile and library"])


@router.get("")
async def profile(user: CurrentUser) -> Profile:
    return Profile.model_validate(user)


@router.put("")
async def update_profile(data: ProfileUpdate, user: CurrentUser, db: Db) -> Profile:
    row = await (await db.execute(
        """UPDATE users SET display_name = %s, language = %s,
            bio = COALESCE(%s, bio), theme = COALESCE(%s, theme)
        WHERE id = %s RETURNING id, email, display_name, language, role, bio, theme, avatar_version""",
        (data.display_name, data.language, data.bio, data.theme, user["id"]),
    )).fetchone()
    await db.commit()
    return Profile.model_validate(row)


@router.get("/watchlist")
async def watchlist(user: CurrentUser, db: Db, lang: Locale) -> list[MovieSummary]:
    rows = await db.execute(
        MOVIE_SELECT + " JOIN watchlist ON movies.id = watchlist.movie_id"
        " WHERE watchlist.user_id = %s ORDER BY movies.id DESC",
        (user["id"],),
    )
    return [movie_summary(row, lang) async for row in rows]


@router.put("/watchlist/{movie_id}", status_code=204)
async def add_to_watchlist(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    try:
        await db.execute(
            "INSERT INTO watchlist (user_id, movie_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
            (user["id"], movie_id),
        )
    except ForeignKeyViolation as error:
        raise ApiError(404, "movie_not_found") from error
    await db.commit()


@router.delete("/watchlist/{movie_id}", status_code=204)
async def remove_from_watchlist(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    await db.execute("DELETE FROM watchlist WHERE user_id = %s AND movie_id = %s", (user["id"], movie_id))
    await db.commit()


PROGRESS_SELECT = f"""
    SELECT clips.*, {CLIP_PREMIUM} AS effective_premium, progress.position_seconds, progress.updated_at
    FROM progress JOIN clips ON clips.id = progress.clip_id
    JOIN movies ON movies.id = clips.movie_id
    WHERE progress.user_id = %s
"""


def saved_progress(row: DictRow, lang: Language) -> SavedProgress:
    return SavedProgress(
        clip=clip_summary(row, lang), position_seconds=row["position_seconds"],
        completed=row["position_seconds"] >= row["duration_seconds"], updated_at=row["updated_at"],
    )


@router.get("/progress")
async def progress(user: CurrentUser, db: Db, lang: Locale) -> list[SavedProgress]:
    rows = await db.execute(PROGRESS_SELECT + " ORDER BY progress.updated_at DESC, progress.clip_id DESC", (user["id"],))
    return [saved_progress(row, lang) async for row in rows]


@router.put("/progress/{clip_id}")
async def update_progress(
    clip_id: PathId, data: ProgressInput, user: CurrentUser, db: Db, lang: Locale,
) -> SavedProgress:
    # Serialize duration validation with administrative edits to the same clip.
    clip = await (await db.execute(
        "SELECT duration_seconds FROM clips WHERE id = %s FOR SHARE", (clip_id,),
    )).fetchone()
    if clip is None:
        raise ApiError(404, "clip_not_found")
    if data.position_seconds > clip["duration_seconds"]:
        raise ApiError(422, "invalid_position")
    await db.execute(
        """INSERT INTO progress (user_id, clip_id, position_seconds, updated_at)
        VALUES (%s, %s, %s, %s)
        ON CONFLICT (user_id, clip_id) DO UPDATE SET
            position_seconds = excluded.position_seconds, updated_at = excluded.updated_at""",
        (user["id"], clip_id, data.position_seconds, int(time.time())),
    )
    row = await (await db.execute(PROGRESS_SELECT + " AND progress.clip_id = %s", (user["id"], clip_id))).fetchone()
    await db.commit()
    return saved_progress(row, lang)
