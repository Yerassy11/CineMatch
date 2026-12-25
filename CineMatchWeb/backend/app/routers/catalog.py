from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse
from psycopg.rows import DictRow
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError, Locale
from ..core.media import POSTER_TYPES, find_media, find_poster
from ..core.security import OptionalUser
from ..db.connection import Db, Pool
from ..models.catalog import CatalogKind, ClipDetail, GenreSummary, MovieDetail, MovieSummary, SearchResults
from ..models.common import LANGUAGES, MAX_DB_INTEGER
from ..services.catalog import CLIP_SELECT, MOVIE_SELECT, clip_summary, localized, movie_summary
from ..services.subscriptions import premium_expiration
from .parameters import Offset, PageSize, PathId


router = APIRouter(tags=["Catalog"])


@router.get("/genres")
async def genres(db: Db, lang: Locale) -> list[GenreSummary]:
    rows = await db.execute(f"SELECT * FROM genres ORDER BY lower(COALESCE(name_{lang}, name_ru) COLLATE pg_c_utf8), id")
    return [GenreSummary(id=row["id"], name=localized(row, "name", lang)) async for row in rows]


@router.get("/movies")
async def movies(
    db: Db, lang: Locale, genre_id: Annotated[int | None, Query(gt=0, le=MAX_DB_INTEGER)] = None,
    limit: PageSize = 24, offset: Offset = 0, kind: CatalogKind | None = None,
) -> list[MovieSummary]:
    query = MOVIE_SELECT
    filters = []
    params = []
    if genre_id is not None:
        filters.append("movies.genre_id = %s")
        params.append(genre_id)
    if kind is not None:
        filters.append("movies.kind = %s")
        params.append(kind)
    if filters:
        query += " WHERE " + " AND ".join(filters)
    query += " ORDER BY movies.release_year DESC NULLS LAST, movies.id DESC LIMIT %s OFFSET %s"
    rows = await db.execute(query, (*params, limit, offset))
    return [movie_summary(row, lang) async for row in rows]


@router.get("/movies/{movie_id}")
async def movie(movie_id: PathId, db: Db, lang: Locale) -> MovieDetail:
    row = await (await db.execute(MOVIE_SELECT + " WHERE movies.id = %s", (movie_id,))).fetchone()
    if row is None:
        raise ApiError(404, "movie_not_found")
    order = "clips.id"
    if row["kind"] == "series":
        order = "clips.is_trailer, COALESCE(clips.season_number, 1), clips.episode_number NULLS LAST, clips.id"
    clips = await db.execute(CLIP_SELECT + " WHERE clips.movie_id = %s ORDER BY " + order, (movie_id,))
    return MovieDetail(
        **movie_summary(row, lang).model_dump(),
        backdrop_url=f"/api/v1/movies/{movie_id}/backdrop" if row["backdrop_filename"] else None,
        clips=[clip_summary(c, lang) async for c in clips],
    )


@router.get("/movies/{movie_id}/poster", response_class=FileResponse)
async def poster(movie_id: PathId, pool: Pool) -> FileResponse:
    return await movie_image(movie_id, pool, "poster_filename")


@router.get("/movies/{movie_id}/backdrop", response_class=FileResponse)
async def backdrop(movie_id: PathId, pool: Pool) -> FileResponse:
    return await movie_image(movie_id, pool, "backdrop_filename")


async def movie_image(movie_id: int, pool: Pool, field: str) -> FileResponse:
    async with pool.connection() as db:
        cursor = await db.execute(
            "SELECT poster_filename, backdrop_filename FROM movies WHERE id = %s", (movie_id,),
        )
        row = await cursor.fetchone()
    if row is None or not row[field]:
        raise ApiError(404, "poster_not_found")
    path = await run_in_threadpool(find_poster, row[field])
    return FileResponse(path, media_type=POSTER_TYPES[path.suffix], headers={"X-Content-Type-Options": "nosniff"})


@router.get("/clips/{clip_id}")
async def clip(clip_id: PathId, db: Db, lang: Locale) -> ClipDetail:
    row = await (await db.execute(CLIP_SELECT + " WHERE clips.id = %s", (clip_id,))).fetchone()
    if row is None:
        raise ApiError(404, "clip_not_found")
    return ClipDetail(**clip_summary(row, lang).model_dump(), movie_kind=row["movie_kind"])


@router.get("/clips/{clip_id}/stream", response_class=FileResponse)
@router.head("/clips/{clip_id}/stream", response_class=FileResponse)
async def stream(clip_id: PathId, user: OptionalUser, pool: Pool) -> FileResponse:
    async with pool.connection() as db:
        row = await (await db.execute(CLIP_SELECT + " WHERE clips.id = %s", (clip_id,))).fetchone()
        if row is None:
            raise ApiError(404, "clip_not_found")
        if row["effective_premium"]:
            if user is None:
                raise ApiError(401, "authentication_required", authenticate=True)
            if user["role"] != "admin" and await premium_expiration(db, user["id"]) is None:
                raise ApiError(403, "premium_required")
    path = await run_in_threadpool(find_media, row["filename"])
    return FileResponse(path, media_type="video/mp4")


async def search_rows(
    db: Db, query: str, names: tuple[str, ...], term: str, limit: int,
    extra_fields: tuple[str, ...] = (),
) -> list[DictRow]:
    # Column names come from the catalog schema. Search values are always bound parameters.
    needle = "lower(%(term)s COLLATE pg_c_utf8)"
    titles = [f"lower({field} COLLATE pg_c_utf8)" for field in names]
    positions = [f"strpos({title}, {needle})" for title in titles]
    extra_positions = [
        f"strpos(lower({field} COLLATE pg_c_utf8), {needle})" for field in extra_fields
    ]
    exact = " OR ".join(f"{title} = {needle}" for title in titles)
    prefix = " OR ".join(f"{position} = 1" for position in positions)
    in_title = " OR ".join(f"{position} > 0" for position in positions)
    match = " OR ".join(f"{position} > 0" for position in (*positions, *extra_positions))
    sort_title = f"COALESCE({', '.join(titles)})"
    return await (await db.execute(
        f"""{query} WHERE {match}
        ORDER BY CASE
            WHEN {exact} THEN 0
            WHEN {prefix} THEN 1
            WHEN {in_title} THEN 2
            ELSE 3
        END, {sort_title}, 1
        LIMIT %(limit)s""",
        {"term": term, "limit": limit},
    )).fetchall()


@router.get("/search")
async def search(
    db: Db, lang: Locale, q: Annotated[str, Query(min_length=1, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=30)] = 10,
) -> SearchResults:
    term = q.strip()
    if not term or "\x00" in term:
        raise ApiError(422, "invalid_request")
    preferred = tuple(dict.fromkeys((lang, "ru", *LANGUAGES)))
    movies = await search_rows(
        db, MOVIE_SELECT, tuple(f"movies.title_{code}" for code in preferred), term, limit,
        tuple(f"{field}_{code}" for field in ("movies.description", "genres.name") for code in LANGUAGES),
    )
    genres = await search_rows(db, "SELECT * FROM genres", tuple(f"name_{code}" for code in preferred), term, limit)
    clips = await search_rows(db, CLIP_SELECT, tuple(f"clips.title_{code}" for code in preferred), term, limit)
    return SearchResults(
        movies=[movie_summary(row, lang) for row in movies],
        genres=[GenreSummary(id=row["id"], name=localized(row, "name", lang)) for row in genres],
        clips=[clip_summary(row, lang) for row in clips],
    )
