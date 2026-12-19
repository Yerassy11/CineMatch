import secrets
import time

from fastapi import APIRouter, Response
from psycopg.errors import UniqueViolation

from ..core.localization import ApiError
from ..core.security import CurrentUser, SESSION_SECONDS, dummy_hash, password_hash, token_digest
from ..db.connection import Db
from ..models.accounts import Credentials, Profile, Register, SessionToken


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=201)
def register(data: Register, db: Db) -> Profile:
    try:
        row = db.execute(
            """INSERT INTO users (email, password_hash, display_name, language) VALUES (%s, %s, %s, %s)
            RETURNING id, email, display_name, language, role""",
            (data.email.casefold(), password_hash.hash(data.password), data.display_name, data.language),
        ).fetchone()
    except UniqueViolation as error:
        raise ApiError(409, "email_in_use") from error
    db.commit()
    return Profile.model_validate(row)


@router.post("/login")
def login(data: Credentials, db: Db, response: Response) -> SessionToken:
    user = db.execute(
        "SELECT id, password_hash FROM users WHERE email = %s", (data.email.casefold(),),
    ).fetchone()
    stored_hash = user["password_hash"] if user is not None else dummy_hash
    if not password_hash.verify(data.password, stored_hash) or user is None:
        raise ApiError(401, "invalid_credentials", authenticate=True)
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires_at <= %s", (now,))
    db.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (%s, %s, %s)",
        (token_digest(token), user["id"], now + SESSION_SECONDS),
    )
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return SessionToken(access_token=token, expires_in=SESSION_SECONDS)


@router.post("/logout", status_code=204)
def logout(db: Db, user: CurrentUser) -> None:
    db.execute("DELETE FROM sessions WHERE token_hash = %s", (user["token_hash"],))
    db.commit()
