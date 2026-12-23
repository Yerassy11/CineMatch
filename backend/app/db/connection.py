from asyncio import SelectorEventLoop
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated

import psycopg
from fastapi import Depends, Request
from psycopg.rows import DictRow, dict_row
from psycopg_pool import AsyncConnectionPool

from ..core.config import settings


def database_url() -> str:
    dsn = settings().database_url
    if dsn is None or not dsn.get_secret_value():
        raise RuntimeError("Set CINEMATCH_DATABASE_URL in backend/.env or the environment.")
    return dsn.get_secret_value()


@contextmanager
def connect() -> Iterator[psycopg.Connection[DictRow]]:
    with psycopg.connect(database_url(), row_factory=dict_row, connect_timeout=5) as connection:
        yield connection


def initialize() -> None:
    (settings().media_dir / "posters").mkdir(parents=True, exist_ok=True)
    schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
    with connect() as db:
        if db.info.server_version < 170000 or db.info.parameter_status("server_encoding") != "UTF8":
            raise RuntimeError("CineMatch requires PostgreSQL 17 or newer with a UTF-8 database.")
        db.execute("SELECT pg_advisory_xact_lock(2026121901)")
        db.execute(schema)


def selector_loop() -> SelectorEventLoop:
    return SelectorEventLoop()


AsyncDb = psycopg.AsyncConnection[DictRow]


def connection_pool() -> AsyncConnectionPool[AsyncDb]:
    return AsyncConnectionPool(
        database_url(), kwargs={"row_factory": dict_row, "connect_timeout": 5},
        min_size=1, max_size=10, timeout=5, open=False,
    )


async def get_pool(request: Request) -> AsyncConnectionPool[AsyncDb]:
    return request.app.state.db_pool


Pool = Annotated[AsyncConnectionPool[AsyncDb], Depends(get_pool)]


async def get_db(pool: Pool) -> AsyncIterator[AsyncDb]:
    async with pool.connection() as connection:
        yield connection


Db = Annotated[AsyncDb, Depends(get_db)]
