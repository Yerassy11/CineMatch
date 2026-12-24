from typing import Annotated, Literal

from fastapi import APIRouter, Query
from psycopg.errors import UniqueViolation
from pydantic import AwareDatetime, BaseModel, EmailStr, Field, FutureDatetime
from starlette.concurrency import run_in_threadpool

from ..core.localization import ApiError
from ..core.security import CurrentUser, hash_password
from ..db.connection import Db
from ..models.accounts import Register
from ..models.common import Input, Language, ShortText
from ..models.subscriptions import PaidPlan
from .parameters import Offset, PageSize, PathId


router = APIRouter()
Role = Literal["user", "admin"]
SearchTerm = Annotated[str, Query(max_length=120, pattern=r"^[^\x00]*$")]
USER_FIELDS = "id, email, display_name, role, language"
DIRECTORY = """
    SELECT users.id, users.email, users.display_name, users.role, users.language,
           s.billing_plan, s.active_until AS expires_at,
           COALESCE(s.active_until > CURRENT_TIMESTAMP, FALSE) AS active
    FROM users LEFT JOIN subscriptions AS s ON s.user_id = users.id
"""
MATCH_USER = """
    (users.id::text = %(q)s OR strpos(lower(users.email COLLATE pg_c_utf8), lower(%(q)s COLLATE pg_c_utf8)) > 0
    OR strpos(lower(users.display_name COLLATE pg_c_utf8), lower(%(q)s COLLATE pg_c_utf8)) > 0)
"""


class AdminUserInput(Input):
    email: Annotated[EmailStr, Field(max_length=254)]
    display_name: ShortText
    role: Role
    language: Language


class AdminUserCreate(Register):
    role: Role = "user"


class AdminUser(BaseModel):
    id: int
    email: EmailStr
    display_name: str
    role: Role
    language: Language


class AdminUserRow(AdminUser):
    billing_plan: PaidPlan | None
    expires_at: AwareDatetime | None
    active: bool


class SubscriptionInput(Input):
    billing_plan: PaidPlan
    expires_at: Annotated[AwareDatetime, FutureDatetime]


@router.get("/overview")
async def overview(db: Db) -> dict[str, int]:
    return await (await db.execute(
        """SELECT (SELECT count(*) FROM users) AS users,
                  (SELECT count(*) FROM subscriptions WHERE active_until > CURRENT_TIMESTAMP) AS active_subscriptions,
                  (SELECT count(*) FROM movies WHERE kind = 'movie') AS films,
                  (SELECT count(*) FROM movies WHERE kind = 'series') AS series,
                  (SELECT count(*) FROM genres) AS genres,
                  (SELECT count(*) FROM clips) AS clips""",
    )).fetchone()


@router.get("/users", response_model=list[AdminUserRow])
async def users(
    db: Db, q: SearchTerm = "", role: Role | None = None, limit: PageSize = 20, offset: Offset = 0,
) -> list[dict]:
    cursor = await db.execute(
        DIRECTORY + " WHERE " + MATCH_USER + ("" if role is None else " AND users.role = %(role)s")
        + " ORDER BY users.id DESC LIMIT %(limit)s OFFSET %(offset)s",
        {"q": q.strip(), "role": role, "limit": limit, "offset": offset},
    )
    return await cursor.fetchall()


@router.get("/users/{user_id}", response_model=AdminUserRow)
async def user_detail(user_id: PathId, db: Db) -> dict:
    row = await (await db.execute(DIRECTORY + " WHERE users.id = %s", (user_id,))).fetchone()
    if row is None:
        raise ApiError(404, "user_not_found")
    return row


async def lock_user_admin(db: Db, actor_id: int) -> None:
    # Serialize administrator changes and recheck the actor after another admin may have demoted them.
    await db.execute("SELECT pg_advisory_xact_lock(2026122002)")
    current = await (await db.execute("SELECT role FROM users WHERE id = %s", (actor_id,))).fetchone()
    if current is None or current["role"] != "admin":
        raise ApiError(403, "admin_required")


@router.post("/users", response_model=AdminUser, status_code=201)
async def create_user(data: AdminUserCreate, db: Db, actor: CurrentUser) -> dict:
    password_hash = await run_in_threadpool(hash_password, data.password)
    await lock_user_admin(db, actor["id"])
    try:
        row = await (await db.execute(
            f"""INSERT INTO users (display_name, email, password_hash, language, role)
                VALUES (%s, %s, %s, %s, %s) RETURNING {USER_FIELDS}""",
            (data.display_name, data.email.casefold(), password_hash, data.language, data.role),
        )).fetchone()
    except UniqueViolation as error:
        raise ApiError(409, "email_in_use") from error
    await db.commit()
    return row


@router.put("/users/{user_id}", response_model=AdminUser)
async def update_user(user_id: PathId, data: AdminUserInput, db: Db, actor: CurrentUser) -> dict:
    if actor["id"] == user_id and data.role != "admin":
        raise ApiError(409, "admin_self_change")
    await lock_user_admin(db, actor["id"])
    previous = await (await db.execute(
        "SELECT role FROM users WHERE id = %s FOR NO KEY UPDATE", (user_id,),
    )).fetchone()
    if previous is None:
        raise ApiError(404, "user_not_found")
    try:
        saved = await (await db.execute(
            f"""UPDATE users SET display_name = %s, email = %s, language = %s, role = %s
                  WHERE id = %s RETURNING {USER_FIELDS}""",
            (data.display_name, data.email.casefold(), data.language, data.role, user_id),
        )).fetchone()
    except UniqueViolation as error:
        raise ApiError(409, "email_in_use") from error
    if previous["role"] != data.role:
        await db.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
    await db.commit()
    return saved


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(user_id: PathId, db: Db, actor: CurrentUser) -> None:
    if actor["id"] == user_id:
        raise ApiError(409, "admin_self_change")
    await lock_user_admin(db, actor["id"])
    result = await db.execute("DELETE FROM users WHERE id = %s", (user_id,))
    if not result.rowcount:
        raise ApiError(404, "user_not_found")
    await db.commit()


@router.get("/subscriptions", response_model=list[AdminUserRow])
async def subscriptions(
    db: Db, q: SearchTerm = "", status: Literal["all", "active", "expired"] = "active",
    limit: PageSize = 20, offset: Offset = 0,
) -> list[dict]:
    cursor = await db.execute(
        DIRECTORY + " WHERE s.user_id IS NOT NULL AND " + MATCH_USER
        + """ AND (%(status)s = 'all' OR (s.active_until > CURRENT_TIMESTAMP) = (%(status)s = 'active'))
              ORDER BY s.active_until DESC, users.id DESC LIMIT %(limit)s OFFSET %(offset)s""",
        {"q": q.strip(), "status": status, "limit": limit, "offset": offset},
    )
    return await cursor.fetchall()


@router.put("/subscriptions/{user_id}", response_model=AdminUserRow)
async def set_subscription(user_id: PathId, data: SubscriptionInput, db: Db, actor: CurrentUser) -> dict:
    await lock_user_admin(db, actor["id"])
    user = await user_detail(user_id, db)
    await db.execute(
        """INSERT INTO subscriptions (user_id, billing_plan, active_until) VALUES (%s, %s, %s)
           ON CONFLICT (user_id) DO UPDATE SET billing_plan = EXCLUDED.billing_plan,
                                              active_until = EXCLUDED.active_until""",
        (user_id, data.billing_plan, data.expires_at),
    )
    user = await user_detail(user["id"], db)
    await db.commit()
    return user


@router.delete("/subscriptions/{user_id}", status_code=204)
async def remove_subscription(user_id: PathId, db: Db, actor: CurrentUser) -> None:
    await lock_user_admin(db, actor["id"])
    await user_detail(user_id, db)
    await db.execute("DELETE FROM subscriptions WHERE user_id = %s", (user_id,))
    await db.commit()
