from typing import Literal

from fastapi import APIRouter, Depends
from psycopg.errors import ForeignKeyViolation, UniqueViolation

from ..core.localization import ApiError
from ..core.media import find_media
from ..core.security import require_admin
from ..db.connection import Db
from ..models.catalog import AdminClip, AdminGenre, AdminMovie, ClipInput, GenreInput, MovieInput
from .parameters import Offset, PageSize, PathId


router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(require_admin)])
Table = Literal["genres", "movies", "clips"]
NOT_FOUND = {"genres": "genre_not_found", "movies": "movie_not_found", "clips": "clip_not_found"}


def records(db: Db, table: Table, limit: int, offset: int) -> list[dict]:
    return [dict(row) for row in db.execute(
        f"SELECT * FROM {table} ORDER BY id DESC LIMIT %s OFFSET %s", (limit, offset),
    )]


def record(db: Db, table: Table, record_id: int) -> dict:
    row = db.execute(f"SELECT * FROM {table} WHERE id = %s", (record_id,)).fetchone()
    if row is None:
        raise ApiError(404, NOT_FOUND[table])
    return dict(row)


def write_record(
    db: Db, table: Table, data: GenreInput | MovieInput | ClipInput, record_id: int | None = None,
) -> dict:
    values = data.model_dump(exclude_unset=record_id is not None)
    try:
        if record_id is None:
            columns = ", ".join(values)
            placeholders = ", ".join(f"%({name})s" for name in values)
            row = db.execute(
                f"INSERT INTO {table} ({columns}) VALUES ({placeholders}) RETURNING *", values,
            ).fetchone()
        else:
            assignments = ", ".join(f"{name} = %({name})s" for name in values)
            row = db.execute(
                f"UPDATE {table} SET {assignments} WHERE id = %(id)s RETURNING *",
                {**values, "id": record_id},
            ).fetchone()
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


def delete_record(db: Db, table: Table, record_id: int) -> None:
    try:
        result = db.execute(f"DELETE FROM {table} WHERE id = %s", (record_id,))
    except ForeignKeyViolation as error:
        if table == "genres":
            raise ApiError(409, "genre_in_use") from error
        raise
    if result.rowcount == 0:
        raise ApiError(404, NOT_FOUND[table])
    db.commit()


@router.get("/genres", response_model=list[AdminGenre])
def list_genres(db: Db, limit: PageSize = 30, offset: Offset = 0) -> list[dict]:
    return records(db, "genres", limit, offset)


@router.get("/genres/{genre_id}", response_model=AdminGenre)
def get_genre(genre_id: PathId, db: Db) -> dict:
    return record(db, "genres", genre_id)


@router.post("/genres", response_model=AdminGenre, status_code=201)
def create_genre(data: GenreInput, db: Db) -> dict:
    saved = write_record(db, "genres", data)
    db.commit()
    return saved


@router.put("/genres/{genre_id}", response_model=AdminGenre)
def update_genre(genre_id: PathId, data: GenreInput, db: Db) -> dict:
    saved = write_record(db, "genres", data, genre_id)
    db.commit()
    return saved


@router.delete("/genres/{genre_id}", status_code=204)
def delete_genre(genre_id: PathId, db: Db) -> None:
    delete_record(db, "genres", genre_id)


@router.get("/movies", response_model=list[AdminMovie])
def list_movies(db: Db, limit: PageSize = 30, offset: Offset = 0) -> list[dict]:
    return records(db, "movies", limit, offset)


@router.get("/movies/{movie_id}", response_model=AdminMovie)
def get_movie(movie_id: PathId, db: Db) -> dict:
    return record(db, "movies", movie_id)


@router.post("/movies", response_model=AdminMovie, status_code=201)
def create_movie(data: MovieInput, db: Db) -> dict:
    saved = write_record(db, "movies", data)
    db.commit()
    return saved


@router.put("/movies/{movie_id}", response_model=AdminMovie)
def update_movie(movie_id: PathId, data: MovieInput, db: Db) -> dict:
    saved = write_record(db, "movies", data, movie_id)
    db.commit()
    return saved


@router.delete("/movies/{movie_id}", status_code=204)
def delete_movie(movie_id: PathId, db: Db) -> None:
    delete_record(db, "movies", movie_id)


@router.get("/clips", response_model=list[AdminClip])
def list_clips(db: Db, limit: PageSize = 30, offset: Offset = 0) -> list[dict]:
    return records(db, "clips", limit, offset)


@router.get("/clips/{clip_id}", response_model=AdminClip)
def get_clip(clip_id: PathId, db: Db) -> dict:
    return record(db, "clips", clip_id)


@router.post("/clips", response_model=AdminClip, status_code=201)
def create_clip(data: ClipInput, db: Db) -> dict:
    find_media(data.filename)
    saved = write_record(db, "clips", data)
    db.commit()
    return saved


@router.put("/clips/{clip_id}", response_model=AdminClip)
def update_clip(clip_id: PathId, data: ClipInput, db: Db) -> dict:
    find_media(data.filename)
    saved = write_record(db, "clips", data, clip_id)
    db.execute(
        "UPDATE progress SET position_seconds = %s WHERE clip_id = %s AND position_seconds > %s",
        (data.duration_seconds, clip_id, data.duration_seconds),
    )
    db.commit()
    return saved


@router.delete("/clips/{clip_id}", status_code=204)
def delete_clip(clip_id: PathId, db: Db) -> None:
    delete_record(db, "clips", clip_id)
