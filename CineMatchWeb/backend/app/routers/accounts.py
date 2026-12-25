import time
from typing import Annotated

from fastapi import APIRouter, Request
from psycopg.errors import ForeignKeyViolation
from psycopg.rows import DictRow
from psycopg.types.multirange import Multirange
from psycopg.types.range import Range
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError, Locale
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.accounts import Profile, ProfileUpdate
from ..models.catalog import MovieSummary
from ..models.common import Input, RecordId
from ..models.common import Language
from ..models.library import ProgressInput, Recommendations, SavedProgress
from ..services.catalog import CLIP_PREMIUM, MOVIE_SELECT, clip_summary, movie_summary
from ..services.feedback import movie_preferences
from .parameters import PathId


router = APIRouter(prefix="/me", tags=["Profile and library"])


class FavoriteImport(Input):
    movie_ids: Annotated[list[RecordId], Field(max_length=500)]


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
            """WITH added AS (
                INSERT INTO watchlist (user_id, movie_id) VALUES (%s, %s)
                ON CONFLICT DO NOTHING RETURNING user_id, movie_id
            ) INSERT INTO user_interactions (user_id, movie_id, event_type)
            SELECT user_id, movie_id, 'add_watchlist' FROM added""",
            (user["id"], movie_id),
        )
    except ForeignKeyViolation as error:
        raise ApiError(404, "movie_not_found") from error
    await db.commit()


@router.delete("/watchlist/{movie_id}", status_code=204)
async def remove_from_watchlist(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    await db.execute("DELETE FROM watchlist WHERE user_id = %s AND movie_id = %s", (user["id"], movie_id))
    await db.commit()


@router.get("/favorites")
async def favorites(user: CurrentUser, db: Db, lang: Locale) -> list[MovieSummary]:
    rows = await db.execute(
        MOVIE_SELECT + " JOIN favorites ON movies.id = favorites.movie_id"
        " WHERE favorites.user_id = %s ORDER BY favorites.added_at DESC, movies.id DESC",
        (user["id"],),
    )
    return [movie_summary(row, lang) async for row in rows]


async def save_favorites(db: Db, user_id: int, movie_ids: list[int]) -> None:
    await db.execute(
        """WITH added AS (
            INSERT INTO favorites (user_id, movie_id)
            SELECT %s, id FROM movies WHERE id = ANY(%s)
            ON CONFLICT DO NOTHING RETURNING user_id, movie_id
        ) INSERT INTO user_interactions (user_id, movie_id, event_type)
        SELECT user_id, movie_id, 'add_favorite' FROM added""",
        (user_id, movie_ids),
    )


@router.post("/favorites/import", status_code=204)
async def import_favorites(data: FavoriteImport, user: CurrentUser, db: Db) -> None:
    await save_favorites(db, user["id"], data.movie_ids)
    await db.commit()


@router.put("/favorites/{movie_id}", status_code=204)
async def add_favorite(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    if await (await db.execute("SELECT id FROM movies WHERE id = %s FOR KEY SHARE", (movie_id,))).fetchone() is None:
        raise ApiError(404, "movie_not_found")
    await save_favorites(db, user["id"], [movie_id])
    await db.commit()


@router.delete("/favorites/{movie_id}", status_code=204)
async def remove_favorite(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    await db.execute("DELETE FROM favorites WHERE user_id = %s AND movie_id = %s", (user["id"], movie_id))
    await db.commit()


@router.post("/movie-clicks/{movie_id}", status_code=204)
async def record_movie_click(movie_id: PathId, user: CurrentUser, db: Db) -> None:
    await db.execute(
        """INSERT INTO user_interactions (user_id, movie_id, event_type)
        SELECT %s, id, 'movie_click' FROM movies WHERE id = %s""",
        (user["id"], movie_id),
    )
    await db.commit()


@router.get("/recommendations")
async def recommendations(request: Request, user: CurrentUser, db: Db, lang: Locale) -> Recommendations:
    model = request.app.state.recommender
    if model is None:
        return Recommendations(mode="unavailable", movies=[])

    preferences = await movie_preferences(db, user["id"])
    cursor = await db.execute("SELECT movielens_id FROM movies WHERE movielens_id IS NOT NULL AND kind = 'movie'")
    available = {row["movielens_id"] async for row in cursor}
    ids, personal = await run_in_threadpool(model.rank, preferences, available, 10)
    cursor = await db.execute(
        MOVIE_SELECT + " WHERE movies.movielens_id = ANY(%s) AND movies.kind = 'movie'", (ids,),
    )
    movies = {row["movielens_id"]: movie_summary(row, lang) async for row in cursor}
    return Recommendations(mode="personal" if personal else "popular", movies=[movies[m] for m in ids if m in movies])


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
        "SELECT movie_id, duration_seconds FROM clips WHERE id = %s FOR SHARE", (clip_id,),
    )).fetchone()
    if clip is None:
        raise ApiError(404, "clip_not_found")
    if data.position_seconds > clip["duration_seconds"]:
        raise ApiError(422, "invalid_position")
    duration_ms = clip["duration_seconds"] * 1000
    if any(not 0 <= start < end <= duration_ms for start, end in data.watched_ranges):
        raise ApiError(422, "invalid_position")
    watched = Multirange(Range(start, end) for start, end in data.watched_ranges)
    await db.execute(
        """INSERT INTO progress (user_id, clip_id, position_seconds, updated_at, watched_ranges)
        VALUES (%s, %s, %s, %s, %s::int4multirange)
        ON CONFLICT (user_id, clip_id) DO UPDATE SET
            position_seconds = excluded.position_seconds, updated_at = excluded.updated_at,
            watched_ranges = progress.watched_ranges + excluded.watched_ranges""",
        (user["id"], clip_id, data.position_seconds, int(time.time()), watched),
    )
    if data.event:
        await db.execute(
            "INSERT INTO user_interactions (user_id, movie_id, event_type) VALUES (%s, %s, %s)",
            (user["id"], clip["movie_id"], data.event),
        )
    row = await (await db.execute(PROGRESS_SELECT + " AND progress.clip_id = %s", (user["id"], clip_id))).fetchone()
    await db.commit()
    return saved_progress(row, lang)
