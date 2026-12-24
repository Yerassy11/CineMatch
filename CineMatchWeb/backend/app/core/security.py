import hashlib
import re
import secrets
import time
from contextlib import contextmanager
from threading import BoundedSemaphore
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import DictRow
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

from ..db.connection import Pool
from .localization import ApiError


password_hash = PasswordHash((Argon2Hasher(),))
dummy_hash = password_hash.hash(secrets.token_urlsafe(32))
password_slots = BoundedSemaphore(4)
bearer = HTTPBearer(auto_error=False)
SESSION_SECONDS = 7 * 24 * 60 * 60
SESSION_TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")


@contextmanager
def password_work():
    if not password_slots.acquire(blocking=False):
        raise ApiError(429, "rate_limited", retry_after=1)
    try:
        yield password_hash
    finally:
        password_slots.release()


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def hash_password(password: str) -> str:
    with password_work() as hasher:
        return hasher.hash(password)


def verify_password(password: str, stored_hash: str) -> tuple[bool, str | None]:
    with password_work() as hasher:
        return hasher.verify_and_update(password, stored_hash)


async def optional_user(
    pool: Pool, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> DictRow | None:
    if credentials is None:
        return None
    return await session_user(pool, credentials.credentials)


async def session_user(pool: Pool, token: str) -> DictRow | None:
    if not SESSION_TOKEN.fullmatch(token):
        return None
    async with pool.connection() as db:
        return await (await db.execute(
            """SELECT users.id, users.email, users.display_name, users.language, users.role,
                users.bio, users.theme, users.avatar_version, sessions.token_hash
            FROM sessions JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = %s AND sessions.expires_at > %s""",
            (token_digest(token), int(time.time())),
        )).fetchone()


OptionalUser = Annotated[DictRow | None, Depends(optional_user)]


async def current_user(user: OptionalUser) -> DictRow:
    if user is None:
        raise ApiError(401, "authentication_required", authenticate=True)
    return user


CurrentUser = Annotated[DictRow, Depends(current_user)]


async def require_admin(user: CurrentUser) -> None:
    if user["role"] != "admin":
        raise ApiError(403, "admin_required")
