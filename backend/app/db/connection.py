from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated

import psycopg
from fastapi import Depends
from psycopg.rows import DictRow, dict_row

from ..core.config import settings


@contextmanager
def connect() -> Iterator[psycopg.Connection[DictRow]]:
    dsn = settings().database_url
    if dsn is None or not dsn.get_secret_value():
        raise RuntimeError("Set KINOLOG_DATABASE_URL in backend/.env or the environment.")
    with psycopg.connect(dsn.get_secret_value(), row_factory=dict_row, connect_timeout=5) as connection:
        yield connection


def initialize() -> None:
    settings().media_dir.mkdir(parents=True, exist_ok=True)
    schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
    with connect() as db:
        if db.info.server_version < 170000 or db.info.parameter_status("server_encoding") != "UTF8":
            raise RuntimeError("KinoLog requires PostgreSQL 17 or newer with a UTF-8 database.")
        db.execute("SELECT pg_advisory_xact_lock(2026121901)")
        db.execute(schema)


def get_db() -> Iterator[psycopg.Connection[DictRow]]:
    with connect() as connection:
        yield connection


Db = Annotated[psycopg.Connection[DictRow], Depends(get_db)]
