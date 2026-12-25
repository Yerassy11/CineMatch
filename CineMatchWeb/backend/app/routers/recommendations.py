from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError, Locale
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.common import Input, RecordId
from ..models.library import Recommendations
from ..services.catalog import MOVIE_SELECT, localized, movie_summary
from ..services.feedback import movie_preferences
from .accounts import save_favorites
from .parameters import PathId


router = APIRouter(tags=["Recommendations"])
Limit = Annotated[int, Query(ge=1, le=20)]


class Selection(Input):
    movie_ids: list[RecordId] = Field(default_factory=list, max_length=5)
    genres: list[str] = Field(default_factory=list, max_length=19)
    skip: bool = False


class Rating(Input):
    movie_id: RecordId
    rating: int = Field(ge=1, le=10)


@router.post("/ratings")
async def rate(data: Rating, user: CurrentUser, db: Db):
    row = await (await db.execute(
        """INSERT INTO ratings (user_id, movie_id, rating)
        SELECT %s, id, %s FROM movies WHERE id = %s
        ON CONFLICT (user_id, movie_id) DO UPDATE SET rating = excluded.rating, updated_at = CURRENT_TIMESTAMP
        RETURNING movie_id, rating""", (user["id"], data.rating, data.movie_id),
    )).fetchone()
    if not row:
        raise ApiError(404, "movie_not_found")
    await db.commit()
    return row


async def selection(db, user_id):
    return await (await db.execute(
        "SELECT preferences_chosen, recommendation_genres FROM users WHERE id = %s", (user_id,),
    )).fetchone()


async def feed(request, db, lang, limit, users=(), similar_to=None, search="", exclude=None):
    model = request.app.state.recommender
    if model is None:
        return {"mode": "unavailable", "model_version": None, "recommendations": []}
    profiles = []
    for uid in users:
        settings = await selection(db, uid)
        profiles.append((await movie_preferences(db, uid), settings["recommendation_genres"]))
    cursor = await db.execute(
        """SELECT movielens_id FROM movies WHERE movielens_id IS NOT NULL AND kind = 'movie'
        AND strpos(lower(concat_ws(' ', title_en, title_ru, title_kk) COLLATE pg_c_utf8),
                   lower(%s COLLATE pg_c_utf8)) > 0""", (search.strip(),),
    )
    available = {row["movielens_id"] async for row in cursor}
    available.discard(exclude)
    mode, ranked = await run_in_threadpool(model.recommend, available, profiles or [({}, [])], limit, similar_to)
    ids = {mid for mid, _, _, _ in ranked} | {anchor for _, _, _, anchor in ranked if anchor}
    cursor = await db.execute(MOVIE_SELECT + " WHERE movies.movielens_id = ANY(%s)", (list(ids),))
    rows = {row["movielens_id"]: row async for row in cursor}
    items = []
    for mid, score, reason, anchor in ranked:
        if mid not in rows:
            continue
        movie = movie_summary(rows[mid], lang)
        title = localized(rows[anchor], "title", lang) if anchor in rows else None
        items.append(dict(movie.model_dump(), movieId=mid, year=movie.release_year, score=round(score, 6),
                          reason=reason if not anchor or title else "taste", based_on=title))
    return {"mode": mode, "model_version": "V5", "recommendations": items}


@router.get("/me/recommendations")
async def recommendations(request: Request, user: CurrentUser, db: Db, lang: Locale) -> Recommendations:
    result = await feed(request, db, lang, 10, [user["id"]])
    mode = result["mode"]
    return Recommendations(mode=mode if mode in ("unavailable", "popular") else "personal",
                           movies=result["recommendations"])


@router.post("/recommendations/me")
async def personal(request: Request, db: Db, user: CurrentUser, lang: Locale, limit: Limit = 20):
    return await feed(request, db, lang, limit, [user["id"]])


@router.get("/recommendations/popular")
async def popular(request: Request, db: Db, lang: Locale, limit: Limit = 20,
                  q: Annotated[str, Query(max_length=100, pattern=r"^[^\x00]*$")] = ""):
    return await feed(request, db, lang, limit, search=q)


@router.get("/recommendations/similar/{movie_id}")
async def similar(movie_id: PathId, request: Request, db: Db, lang: Locale, limit: Limit = 6):
    row = await (await db.execute(
        "SELECT movielens_id FROM movies WHERE id = %s", (movie_id,),
    )).fetchone()
    if not row:
        raise ApiError(404, "movie_not_found")
    return await feed(request, db, lang, limit, similar_to=row["movielens_id"] or -1)


@router.get("/recommendations/preferences")
async def preferences(request: Request, db: Db, user: CurrentUser):
    model = request.app.state.recommender
    settings = await selection(db, user["id"])
    return {
        "genres": list(model.genres.classes_) if model else [],
        "selected": settings["recommendation_genres"],
        "prompt": bool(model) and not settings["preferences_chosen"] and not await movie_preferences(db, user["id"]),
    }


@router.post("/recommendations/cold")
async def cold(data: Selection, request: Request, db: Db, user: CurrentUser, lang: Locale):
    model = request.app.state.recommender
    if model is None:
        raise ApiError(503, "request_failed")
    if data.skip:
        await db.execute("UPDATE users SET preferences_chosen = TRUE WHERE id = %s", (user["id"],))
    else:
        if data.movie_ids and len(set(data.movie_ids)) != 5 or not set(data.genres) <= set(model.genres.classes_):
            raise ApiError(422, "invalid_request")
        if data.movie_ids:
            cursor = await db.execute(
                "SELECT movielens_id FROM movies WHERE id = ANY(%s) AND kind = 'movie' FOR SHARE", (data.movie_ids,),
            )
            known = [row["movielens_id"] async for row in cursor]
            if len(known) != 5 or any(mid not in model.index for mid in known):
                raise ApiError(422, "invalid_request")
            await save_favorites(db, user["id"], data.movie_ids)
        await db.execute(
            "UPDATE users SET preferences_chosen = TRUE, recommendation_genres = %s WHERE id = %s",
            (list(dict.fromkeys(data.genres)), user["id"]),
        )
    await db.commit()
    return await feed(request, db, lang, 20, [user["id"]])


@router.get("/recommendations/group/{room_id}")
async def group(room_id: UUID, request: Request, db: Db, user: CurrentUser, lang: Locale, limit: Limit = 10):
    room = await (await db.execute(
        """SELECT host_id, guest_id, movies.movielens_id FROM watch_rooms
        JOIN clips ON clips.id = watch_rooms.clip_id JOIN movies ON movies.id = clips.movie_id
        WHERE watch_rooms.id = %s AND expires_at > CURRENT_TIMESTAMP
        AND guest_id IS NOT NULL AND %s IN (host_id, guest_id)""", (room_id, user["id"]),
    )).fetchone()
    if not room:
        raise ApiError(404, "room_not_found")
    return await feed(request, db, lang, limit, [room["host_id"], room["guest_id"]],
                      exclude=room["movielens_id"])
