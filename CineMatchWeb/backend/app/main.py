from contextlib import asynccontextmanager
import logging
from zlib import error as CompressionError

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException
from starlette.concurrency import run_in_threadpool

from .core.config import settings
from .core.localization import MESSAGES, ApiError, select_language
from .db.connection import Db, connection_pool, initialize
from .import_movies import DEFAULT_ARTIFACT
from .routers import recommendations
from .routers import accounts, admin, assistant, auth, catalog, friends, notifications, profile, subscriptions, watch_rooms


def load_recommender():
    if not DEFAULT_ARTIFACT.is_file():
        return None
    try:
        from .services.recommender import CineMatchV5

        return CineMatchV5(DEFAULT_ARTIFACT)
    except (CompressionError, EOFError, ImportError, KeyError, OSError, ValueError):
        logging.getLogger(__name__).exception("Could not load the CineMatch V5 recommender")
        return None


@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_in_threadpool(initialize)
    pool = connection_pool()
    async with pool:
        await pool.wait(timeout=5)
        app.state.db_pool = pool
        app.state.recommender = await run_in_threadpool(load_recommender)
        yield


app = FastAPI(
    title="CineMatch API",
    version="0.2.0",
    lifespan=lifespan,
    openapi_tags=[
        {"name": "Catalog", "description": "Movies, genres, search and MP4 playback."},
        {"name": "Authentication", "description": "Account registration and bearer sessions."},
        {"name": "Profile and library", "description": "Profile, watchlist and playback history."},
        {"name": "Administration", "description": "Bilingual catalog CRUD for administrators."},
        {"name": "Subscriptions", "description": "Demo plans and subscription management."},
        {"name": "Assistant", "description": "Movie recommendations from the CineMatch catalog."},
        {"name": "Friends", "description": "User lookup and friend requests."},
    ],
)


@app.middleware("http")
async def language_headers(request: Request, call_next):
    language = select_language(request)
    request.state.language = language
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/api/v1/"):
        response.headers["Content-Language"] = language
        response.headers.add_vary_header("Accept-Language")
        if path.startswith(("/api/v1/me", "/api/v1/recommendations", "/api/v1/auth", "/api/v1/admin", "/api/v1/assistant", "/api/v1/users", "/api/v1/rooms")) or path.endswith("/stream"):
            response.headers["Cache-Control"] = "no-store"
    return response


origins = settings().cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in origins.split(",") if origin.strip()],
    allow_methods=["GET", "HEAD", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Range"],
    expose_headers=["Accept-Ranges", "Content-Range", "Retry-After"],
)


def error_body(request: Request, code: str) -> dict:
    return {"code": code, "message": MESSAGES[request.state.language][code]}


@app.exception_handler(ApiError)
async def api_error(request: Request, error: ApiError) -> JSONResponse:
    return JSONResponse(error_body(request, error.code), status_code=error.status, headers=error.headers)


@app.exception_handler(PoolTimeout)
async def database_busy(request: Request, error: PoolTimeout) -> JSONResponse:
    return JSONResponse(error_body(request, "database_busy"), status_code=503, headers={"Retry-After": "1"})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    body = error_body(request, "invalid_request")
    body["fields"] = [{"path": issue["loc"], "code": issue["type"]} for issue in error.errors()]
    return JSONResponse(body, status_code=422)


@app.exception_handler(HTTPException)
async def http_error(request: Request, error: HTTPException) -> JSONResponse:
    code = {404: "not_found", 405: "method_not_allowed"}.get(error.status_code, "request_failed")
    return JSONResponse(error_body(request, code), status_code=error.status_code, headers=error.headers)


@app.get("/api/v1/health", tags=["Health"])
async def health(db: Db) -> dict[str, str]:
    await (await db.execute("SELECT 1 FROM users LIMIT 1")).fetchone()
    return {"status": "ok"}


for router in (catalog.router, recommendations.router, auth.router, accounts.router, admin.router, subscriptions.router, assistant.router, friends.router, notifications.router, profile.router, watch_rooms.router):
    app.include_router(router, prefix="/api/v1")
