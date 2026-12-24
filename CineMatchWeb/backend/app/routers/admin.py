from typing import Literal

from fastapi import APIRouter, Depends
from psycopg.errors import ForeignKeyViolation, UniqueViolation
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError
from ..core.media import find_media, find_poster
from ..core.security import require_admin
from ..db.connection import Db
from ..models.catalog import AdminClip, AdminGenre, AdminMovie, ClipInput, GenreInput, MovieInput
from .parameters import Offset, PageSize, PathId
from .admin_accounts import SearchTerm, router as accounts_router


router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(require_admin)])
router.include_router(accounts_router)
Table = Literal["genres", "movies", "clips"]
NOT_FOUND = {"genres": "genre_not_found", "movies": "movie_not_found", "clips": "clip_not_found"}


async def records(db: Db, table: Table, limit: int, offset: int, q: str) -> list[dict]:
    field = "name" if table == "genres" else "title"
    cursor = await db.execute(
        f"""SELECT * FROM {table}
            WHERE id::text = %(q)s
              OR strpos(
                  lower(concat_ws(' ', {field}_ru, {field}_en, {field}_kk) COLLATE pg_c_utf8),
                  lower(%(q)s COLLATE pg_c_utf8)
              ) > 0
            ORDER BY id DESC LIMIT %(limit)s OFFSET %(offset)s""",
        {"q": q.strip(), "limit": limit, "offset": offset},
    )
    return [dict(row) async for row in cursor]


async def record(db: Db, table: Table, record_id: int) -> dict:
    row = await (await db.execute(f"SELECT * FROM {table} WHERE id = %s", (record_id,))).fetchone()
    if row is None:
        raise ApiError(404, NOT_FOUND[table])
    return dict(row)


async def write_record(
    db: Db, table: Table, data: GenreInput | MovieInput | ClipInput, record_id: int | None = None,
) -> dict:
    values = data.model_dump(exclude_unset=record_id is not None)
    try:
        if record_id is None:
            columns = ", ".join(values)
            placeholders = ", ".join(f"%({name})s" for name in values)
            row = await (await db.execute(
                f"INSERT INTO {table} ({columns}) VALUES ({placeholders}) RETURNING *", values,
            )).fetchone()
        else:
            assignments = ", ".join(f"{name} = %({name})s" for name in values)
            row = await (await db.execute(
                f"UPDATE {table} SET {assignments} WHERE id = %(id)s RETURNING *",
                {**values, "id": record_id},
            )).fetchone()
    except UniqueViolation as error:
        if table == "genres":
            raise ApiError(409, "duplicate_genre") from error
        raise
    except ForeignKeyViolation as error:
        code = "genre_not_found" if table == "movies" else "movie_not_found"
        raise ApiError(404, code) from error
    if row is None:
        raise ApiError(404, NOT_FOUND[table])
    return dict(row)


async def delete_record(db: Db, table: Table, record_id: int) -> None:
    try:
        result = await db.execute(f"DELETE FROM {table} WHERE id = %s", (record_id,))
    except ForeignKeyViolation as error:
        if table == "genres":
            raise ApiError(409, "genre_in_use") from error
        raise
    if result.rowcount == 0:
        raise ApiError(404, NOT_FOUND[table])
    await db.commit()


@router.get("/genres", response_model=list[AdminGenre])
async def list_genres(db: Db, limit: PageSize = 30, offset: Offset = 0, q: SearchTerm = "") -> list[dict]:
    return await records(db, "genres", limit, offset, q)


@router.get("/genres/{genre_id}", response_model=AdminGenre)
async def get_genre(genre_id: PathId, db: Db) -> dict:
    return await record(db, "genres", genre_id)


@router.post("/genres", response_model=AdminGenre, status_code=201)
async def create_genre(data: GenreInput, db: Db) -> dict:
    saved = await write_record(db, "genres", data)
    await db.commit()
    return saved


@router.put("/genres/{genre_id}", response_model=AdminGenre)
async def update_genre(genre_id: PathId, data: GenreInput, db: Db) -> dict:
    saved = await write_record(db, "genres", data, genre_id)
    await db.commit()
    return saved


@router.delete("/genres/{genre_id}", status_code=204)
async def delete_genre(genre_id: PathId, db: Db) -> None:
    await delete_record(db, "genres", genre_id)


@router.get("/movies", response_model=list[AdminMovie])
async def list_movies(db: Db, limit: PageSize = 30, offset: Offset = 0, q: SearchTerm = "") -> list[dict]:
    return await records(db, "movies", limit, offset, q)


@router.get("/movies/{movie_id}", response_model=AdminMovie)
async def get_movie(movie_id: PathId, db: Db) -> dict:
    return await record(db, "movies", movie_id)


@router.post("/movies", response_model=AdminMovie, status_code=201)
async def create_movie(data: MovieInput, db: Db) -> dict:
    if data.poster_filename:
        await run_in_threadpool(find_poster, data.poster_filename)
    if data.backdrop_filename:
        await run_in_threadpool(find_poster, data.backdrop_filename)
    saved = await write_record(db, "movies", data)
    await db.commit()
    return saved


@router.put("/movies/{movie_id}", response_model=AdminMovie)
async def update_movie(movie_id: PathId, data: MovieInput, db: Db) -> dict:
    if data.poster_filename:
        await run_in_threadpool(find_poster, data.poster_filename)
    if data.backdrop_filename:
        await run_in_threadpool(find_poster, data.backdrop_filename)
    saved = await write_record(db, "movies", data, movie_id)
    await db.commit()
    return saved


@router.delete("/movies/{movie_id}", status_code=204)
async def delete_movie(movie_id: PathId, db: Db) -> None:
    await delete_record(db, "movies", movie_id)


@router.get("/clips", response_model=list[AdminClip])
async def list_clips(db: Db, limit: PageSize = 30, offset: Offset = 0, q: SearchTerm = "") -> list[dict]:
    return await records(db, "clips", limit, offset, q)


@router.get("/clips/{clip_id}", response_model=AdminClip)
async def get_clip(clip_id: PathId, db: Db) -> dict:
    return await record(db, "clips", clip_id)


@router.post("/clips", response_model=AdminClip, status_code=201)
async def create_clip(data: ClipInput, db: Db) -> dict:
    await run_in_threadpool(find_media, data.filename)
    saved = await write_record(db, "clips", data)
    await db.commit()
    return saved


@router.put("/clips/{clip_id}", response_model=AdminClip)
async def update_clip(clip_id: PathId, data: ClipInput, db: Db) -> dict:
    await run_in_threadpool(find_media, data.filename)
    saved = await write_record(db, "clips", data, clip_id)
    await db.execute(
        "UPDATE progress SET position_seconds = %s WHERE clip_id = %s AND position_seconds > %s",
        (data.duration_seconds, clip_id, data.duration_seconds),
    )
    await db.commit()
    return saved


@router.delete("/clips/{clip_id}", status_code=204)
async def delete_clip(clip_id: PathId, db: Db) -> None:
    await delete_record(db, "clips", clip_id)
