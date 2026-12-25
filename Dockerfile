FROM node:24-bookworm-slim AS frontend
WORKDIR /web
COPY CineMatchWeb/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY CineMatchWeb/frontend/ ./
RUN npm run build

FROM nginx:stable-alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend /web/dist/ /usr/share/nginx/html/

FROM python:3.11-slim-bookworm AS api
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
WORKDIR /backend
COPY CineMatchWeb/backend/requirements.txt ./requirements.txt
COPY ml/requirements.txt ./ml-requirements.txt
RUN pip install --no-cache-dir -r requirements.txt -r ml-requirements.txt
RUN useradd --create-home cine && mkdir -p data/media/posters artifacts && chown -R cine:cine data
COPY CineMatchWeb/backend/app/ ./app/
COPY CineMatchWeb/backend/demo_media/ ./demo_media/
USER cine
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
