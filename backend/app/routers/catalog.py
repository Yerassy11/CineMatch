from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse
from psycopg.rows import DictRow

from ..core.localization import ApiError, Locale
from ..core.media import find_media
from ..core.security import OptionalUser
from ..db.connection import Db
from ..models.catalog import ClipSummary, GenreSummary, MovieDetail, MovieSummary, SearchResults
from ..models.common import MAX_DB_INTEGER
from ..services.catalog import MOVIE_SELECT, clip_summary, movie_summary
from ..services.subscriptions import premium_expiration
from .parameters import Offset, PageSize, PathId


router = APIRouter(tags=["Catalog"])


@router.get("/genres")
def genres(db: Db, lang: Locale) -> list[GenreSummary]:
    rows = db.execute(f"SELECT * FROM genres ORDER BY lower(name_{lang} COLLATE pg_c_utf8), id")
    return [GenreSummary(id=row["id"], name=row[f"name_{lang}"]) for row in rows]


@router.get("/movies")
def movies(
    db: Db, lang: Locale, genre_id: Annotated[int | None, Query(gt=0, le=MAX_DB_INTEGER)] = None,
    limit: PageSize = 24, offset: Offset = 0,
) -> list[MovieSummary]:
    query = MOVIE_SELECT
    params = []
    if genre_id is not None:
        query += " WHERE movies.genre_id = %s"
        params.append(genre_id)
    query += " ORDER BY movies.release_year DESC, movies.id DESC LIMIT %s OFFSET %s"
    return [movie_summary(row, lang) for row in db.execute(query, (*params, limit, offset))]


@router.get("/movies/{movie_id}")
def movie(movie_id: PathId, db: Db, lang: Locale) -> MovieDetail:
    row = db.execute(MOVIE_SELECT + " WHERE movies.id = %s", (movie_id,)).fetchone()
    if row is None:
        raise ApiError(404, "movie_not_found")
    clips = db.execute("SELECT * FROM clips WHERE movie_id = %s ORDER BY id", (movie_id,))
    return MovieDetail(**movie_summary(row, lang).model_dump(), clips=[clip_summary(c, lang) for c in clips])


@router.get("/clips/{clip_id}")
def clip(clip_id: PathId, db: Db, lang: Locale) -> ClipSummary:
    row = db.execute("SELECT * FROM clips WHERE id = %s", (clip_id,)).fetchone()
    if row is None:
        raise ApiError(404, "clip_not_found")
    return clip_summary(row, lang)


@router.get("/clips/{clip_id}/stream", response_class=FileResponse)
@router.head("/clips/{clip_id}/stream", response_class=FileResponse)
def stream(clip_id: PathId, db: Db, user: OptionalUser) -> FileResponse:
    row = db.execute("SELECT filename, premium_only FROM clips WHERE id = %s", (clip_id,)).fetchone()
    if row is None:
        raise ApiError(404, "clip_not_found")
    if row["premium_only"]:
        if user is None:
            raise ApiError(401, "authentication_required", authenticate=True)
        if user["role"] != "admin" and premium_expiration(db, user["id"]) is None:
            raise ApiError(403, "premium_required")
    return FileResponse(find_media(row["filename"]), media_type="video/mp4")


def search_rows(
    db: Db, query: str, names: tuple[str, str], term: str, limit: int,
    extra_fields: tuple[str, ...] = (),
) -> list[DictRow]:
    first, second = names
    fields = (*names, *extra_fields)
    primary = f"lower({first} COLLATE pg_c_utf8)"
    secondary = f"lower({second} COLLATE pg_c_utf8)"
    # Column names come from the catalog schema. Search values are always bound parameters.
    needle = "lower(%(term)s COLLATE pg_c_utf8)"
    match = " OR ".join(f"strpos(lower({field} COLLATE pg_c_utf8), {needle}) > 0" for field in fields)
    return db.execute(
        f"""{query} WHERE {match}
        ORDER BY CASE
            WHEN {primary} = {needle} OR {secondary} = {needle} THEN 0
            WHEN strpos({primary}, {needle}) = 1 OR strpos({secondary}, {needle}) = 1 THEN 1
            WHEN strpos({primary}, {needle}) > 0 OR strpos({secondary}, {needle}) > 0 THEN 2
            ELSE 3
        END, {primary}, 1
        LIMIT %(limit)s""",
        {"term": term, "limit": limit},
    ).fetchall()


@router.get("/search")
def search(
    db: Db, lang: Locale, q: Annotated[str, Query(min_length=1, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=30)] = 10,
) -> SearchResults:
    term = q.strip()
    if not term or "\x00" in term:
        raise ApiError(422, "invalid_request")
    other = "en" if lang == "ru" else "ru"
    movies = search_rows(
        db, MOVIE_SELECT, (f"movies.title_{lang}", f"movies.title_{other}"), term, limit,
        ("movies.description_en", "movies.description_ru", "genres.name_en", "genres.name_ru"),
    )
    genres = search_rows(db, "SELECT * FROM genres", (f"name_{lang}", f"name_{other}"), term, limit)
    clips = search_rows(db, "SELECT * FROM clips", (f"title_{lang}", f"title_{other}"), term, limit)
    return SearchResults(
        movies=[movie_summary(row, lang) for row in movies],
        genres=[GenreSummary(id=row["id"], name=row[f"name_{lang}"]) for row in genres],
        clips=[clip_summary(row, lang) for row in clips],
    )
