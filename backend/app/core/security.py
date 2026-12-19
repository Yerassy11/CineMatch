import hashlib
import secrets
import time
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import DictRow
from pwdlib import PasswordHash

from ..db.connection import Db
from .localization import ApiError


password_hash = PasswordHash.recommended()
dummy_hash = password_hash.hash(secrets.token_urlsafe(32))
bearer = HTTPBearer(auto_error=False)
SESSION_SECONDS = 7 * 24 * 60 * 60


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def optional_user(
    db: Db, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> DictRow | None:
    if credentials is None:
        return None
    return db.execute(
        """SELECT users.*, sessions.token_hash FROM sessions JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = %s AND sessions.expires_at > %s""",
        (token_digest(credentials.credentials), int(time.time())),
    ).fetchone()


OptionalUser = Annotated[DictRow | None, Depends(optional_user)]


def current_user(user: OptionalUser) -> DictRow:
    if user is None:
        raise ApiError(401, "authentication_required", authenticate=True)
    return user


CurrentUser = Annotated[DictRow, Depends(current_user)]


def require_admin(user: CurrentUser) -> None:
    if user["role"] != "admin":
        raise ApiError(403, "admin_required")
