# CineMatch

CineMatch recommends ten films on the home page and up to twenty with explanations on the For You page.

## Local Docker deployment

Start Docker Desktop in Linux container mode. Place the trusted V5 export at `CineMatchWeb/backend/artifacts/cinematch_5000_v5.joblib`. Compose mounts it read-only.

For a fresh checkout create a root `.env` containing `CINEMATCH_DB_PASSWORD=` followed by a long random alphanumeric password. Keep this password for the lifetime of the PostgreSQL volume. Optionally add `CINEMATCH_OPENAI_API_KEY` for the chat assistant.

Run from the repository root.

```powershell
docker compose up -d --build --wait --wait-timeout 180
docker compose ps
```

Open [CineMatch](http://localhost:8080) and register a local account. Nginx serves React and proxies API and WebSocket requests to FastAPI. The API initializes the schema, seeds demo clips and imports the V5 catalog before accepting requests. Check [API health](http://localhost:8080/api/v1/health) or run `docker compose logs --tail 50 api`.

Docker uses a separate PostgreSQL 17 database. Accounts and media persist in named volumes across `docker compose down` and `docker compose up -d --wait`. Rebuild after source changes.
