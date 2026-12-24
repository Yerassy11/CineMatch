# CineMatch

CineMatch is a web platform for discovering films and series and watching them together. React and Vite provide the interface, FastAPI serves the API, and PostgreSQL stores the catalog, accounts, subscriptions, notifications, and watch-room data. Video files and images live on disk.

## Run locally

Install PostgreSQL 17 or newer, Python 3.13, and Node.js. Use a UTF-8 PostgreSQL database. For a new installation, create a database and its owner in `psql`:

```sql
CREATE ROLE cinematch LOGIN;
\password cinematch
CREATE DATABASE cinematch OWNER cinematch ENCODING 'UTF8' TEMPLATE template0;
```

Copy `backend/.env.example` to `backend/.env` for a new setup and set `CINEMATCH_DATABASE_URL` to your connection URL. Existing installations can keep their database, role, and legacy environment settings. URL-encode special characters in the password.

On Windows, if your existing PostgreSQL cluster lives in `backend/data/postgres17`, start it from `backend` before starting the API:

```powershell
& 'C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe' start -D data/postgres17 -l data/postgres17.log -o '-h 127.0.0.1 -p 55432' -w
```

From the project root, set up and run the backend:

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.cli seed-clips
.\.venv\Scripts\python.exe -m uvicorn app.main:app --loop app.db.connection:selector_loop --reload
```

The first two Python setup commands are only needed when creating the virtual environment or installing dependencies. The API applies `backend/app/db/schema.sql` at startup. The seed command imports catalog entries and links available media and artwork.

In another terminal, from the project root:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the [site](http://localhost:5173) and [Swagger UI](http://127.0.0.1:8000/docs). Vite forwards API and WebSocket requests to port 8000.

## Features and API

All backend routes use the `/api/v1` prefix. Use `?lang=en`, `?lang=ru`, or `?lang=kk` to select the response language. Search can match text in all three languages.

| Feature | Routes |
| --- | --- |
| Accounts | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /me`, `PUT /me` |
| Catalog | `GET /movies?kind=series`, `GET /movies/{id}`, `GET /genres`, `GET /search?q=interstellar` |
| Playback | `GET /clips/{id}`, `GET /clips/{id}/stream`, `GET /me/progress`, `PUT /me/progress/{clip_id}` |
| Watchlist | `GET /me/watchlist`, `PUT /me/watchlist/{movie_id}`, `DELETE /me/watchlist/{movie_id}` |
| Friends and notifications | `GET /users/{user_id}`, `/me/friend-requests`, `/me/friends`, `/me/notifications` |
| Watch rooms | `POST /rooms`, `PUT /rooms/{id}/invitation`, WebSocket `/rooms/{id}/live` |
| Demo subscriptions | `GET /subscriptions/plans`, `/me/subscription`, `/me/subscription/checkouts` |
| Administration | `/admin/genres`, `/admin/movies`, `/admin/clips`, `/admin/users`, `/admin/subscriptions` |

Sign in to obtain an `access_token` for the `Authorization: Bearer <token>` header. A signed-in viewer can save titles, resume episodes, rate films, and manage friends. The room creator controls synchronized playback. Both viewers can chat, and a message can have a video timestamp.

The demo checkout supports monthly and yearly Premium plans. It simulates payment and updates the subscription's expiration date. Streaming a Premium video requires an active subscription or an administrator account.

## Administration and media

Create the first administrator from `backend`:

```powershell
.\.venv\Scripts\python.exe -m app.cli create-admin admin@example.com
```

The admin panel supports catalog, account, and subscription management. Upload an H.264 MP4 to `backend/data/media` and enter its filename, title, duration, and catalog entry under Clips. For series, set optional season and episode numbers. Put custom cover images in `backend/data/media/posters`. Bundled artwork is in `backend/demo_media/posters`.

Configure the recommendation assistant with `CINEMATCH_OPENAI_API_KEY` and optionally `CINEMATCH_OPENAI_MODEL`. The default model is `gpt-5.4-mini`. Set `CINEMATCH_MEDIA_DIR` to use a different media folder or `CINEMATCH_CORS_ORIGINS` to override allowed origins.

## Project structure

- `backend/app/routers` defines HTTP and WebSocket endpoints.
- `backend/app/models` defines Pydantic request and response models.
- `backend/app/services` contains shared logic for the catalog, assistant, and subscriptions.
- `backend/app/db` holds the PostgreSQL schema and connection pool.
- `frontend/src` contains the React interface and English, Russian, and Kazakh translations.
- `CineMatch-ER.puml` and `CineMatch-Use-Case.puml` describe the database and user-facing flows.
