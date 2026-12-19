import secrets
import time

from fastapi import APIRouter, Request, Response
from psycopg.errors import UniqueViolation
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError
from ..core.rate_limit import consume_limit
from ..core.security import CurrentUser, SESSION_SECONDS, dummy_hash, hash_password, token_digest, verify_password
from ..db.connection import Db
from ..models.accounts import Credentials, Profile, Register, SessionToken


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=201)
async def register(data: Register, db: Db, request: Request) -> Profile:
    address = request.client.host if request.client else "unknown"
    await consume_limit(db, "register_ip", token_digest(address), maximum=10, seconds=3600)
    encoded_password = await run_in_threadpool(hash_password, data.password)
    try:
        row = await (await db.execute(
            """INSERT INTO users (email, password_hash, display_name, language) VALUES (%s, %s, %s, %s)
            RETURNING id, email, display_name, language, role""",
            (data.email.casefold(), encoded_password, data.display_name, data.language),
        )).fetchone()
    except UniqueViolation as error:
        raise ApiError(409, "email_in_use") from error
    await db.commit()
    return Profile.model_validate(row)


@router.post("/login")
async def login(data: Credentials, db: Db, request: Request, response: Response) -> SessionToken:
    address = request.client.host if request.client else "unknown"
    email = data.email.casefold()
    await consume_limit(db, "login_ip", token_digest(address), maximum=30, seconds=900)
    await consume_limit(db, "login_email", token_digest(email), maximum=10, seconds=900)
    user = await (await db.execute(
        "SELECT id, password_hash FROM users WHERE email = %s", (email,),
    )).fetchone()
    stored_hash = user["password_hash"] if user is not None else dummy_hash
    verified, upgraded_hash = await run_in_threadpool(verify_password, data.password, stored_hash)
    if not verified or user is None:
        raise ApiError(401, "invalid_credentials", authenticate=True)
    if upgraded_hash is not None:
        await db.execute(
            "UPDATE users SET password_hash = %s WHERE id = %s AND password_hash = %s",
            (upgraded_hash, user["id"], stored_hash),
        )
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    await db.execute("DELETE FROM sessions WHERE expires_at <= %s", (now,))
    await db.execute("DELETE FROM request_limits WHERE expires_at < %s", (now - 86400,))
    await db.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (%s, %s, %s)",
        (token_digest(token), user["id"], now + SESSION_SECONDS),
    )
    await db.commit()
    response.headers["Cache-Control"] = "no-store"
    return SessionToken(access_token=token, expires_in=SESSION_SECONDS)


@router.post("/logout", status_code=204)
async def logout(user: CurrentUser, db: Db) -> None:
    await db.execute("DELETE FROM sessions WHERE token_hash = %s", (user["token_hash"],))
    await db.commit()
