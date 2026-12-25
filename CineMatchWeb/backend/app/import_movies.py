from pathlib import Path
import re
from zlib import error as CompressionError

from .core.config import BACKEND
from .db.connection import connect


DEFAULT_ARTIFACT = BACKEND / "artifacts" / "cinematch_5000_v5.joblib"
CATALOG_SIZE = 5000
CATALOG_FIELDS = ["movieId", "title", "year", "genres", "overview", "director", "poster_url"]
TMDB_POSTER = re.compile(r"https://image\.tmdb\.org/t/p/w[0-9]+/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)")


def catalog_rows(artifact: Path) -> list[tuple]:
    try:
        from joblib import load
        from pandas import isna

        catalog = load(artifact)["catalog"]
    except (OSError, EOFError, CompressionError, ImportError, KeyError, ValueError) as error:
        raise SystemExit(f"Cannot load the model catalog from {artifact}: {error}") from None

    if not set(CATALOG_FIELDS).issubset(catalog.columns):
        raise SystemExit("The artifact catalog is missing required movie fields.")
    if len(catalog) != CATALOG_SIZE or not catalog["movieId"].is_unique:
        raise SystemExit(f"Expected {CATALOG_SIZE} distinct MovieLens movie IDs in the artifact.")

    rows = []
    for movie_id, title, year, genres, overview, director, poster in catalog[CATALOG_FIELDS].itertuples(
        index=False, name=None,
    ):
        if isna(movie_id) or int(movie_id) <= 0 or not isinstance(title, str) or not title.strip():
            raise SystemExit(f"Invalid catalog entry for MovieLens movie {movie_id}.")
        genre = next(iter(genres), "Uncategorized")
        if genre == "Sci-Fi":
            genre = "Science Fiction"
        creator = None if isna(director) else str(director).split("|", 1)[0].strip()[:120] or None
        description = "" if isna(overview) else str(overview).strip()
        rows.append((
            int(movie_id), title.strip(), None if isna(year) else int(year), genre,
            description or "—", creator, poster if isinstance(poster, str) and TMDB_POSTER.fullmatch(poster) else None,
        ))
    return rows


def import_model_catalog(artifact: Path) -> None:
    rows = catalog_rows(artifact)
    with connect() as db:
        # The bundled clip importer uses the same lock when matching existing movies.
        db.execute("SELECT pg_advisory_xact_lock(2026122001)")
        db.execute("""CREATE TEMP TABLE model_catalog (
            movielens_id INTEGER PRIMARY KEY, title TEXT NOT NULL, release_year INTEGER, genre TEXT NOT NULL,
            description TEXT NOT NULL, creator TEXT, poster_url TEXT
        ) ON COMMIT DROP""")
        with db.cursor().copy("COPY model_catalog FROM STDIN") as copy:
            for row in rows:
                copy.write_row(row)

        linked = db.execute("""
            WITH matches AS (
                SELECT m.id, c.movielens_id, c.poster_url,
                       count(*) OVER (PARTITION BY m.id) AS source_count,
                       count(*) OVER (PARTITION BY c.movielens_id) AS target_count
                FROM model_catalog AS c JOIN movies AS m
                  ON m.kind = 'movie' AND m.release_year = c.release_year
                  AND lower(m.title_en COLLATE pg_c_utf8) = lower(c.title COLLATE pg_c_utf8)
                WHERE m.movielens_id IS NULL
                  AND NOT EXISTS (SELECT 1 FROM movies WHERE movielens_id = c.movielens_id)
            )
            UPDATE movies AS m SET movielens_id = matches.movielens_id, catalog_poster_url = matches.poster_url
            FROM matches WHERE m.id = matches.id AND source_count = 1 AND target_count = 1
        """).rowcount

        db.execute("""
            INSERT INTO genres (name_en, name_ru)
            SELECT DISTINCT genre, genre FROM model_catalog
            ON CONFLICT DO NOTHING
        """)
        inserted = db.execute("""
            INSERT INTO movies (movielens_id, title_en, title_ru, release_year, genre_id,
                               description_en, description_ru, creator, catalog_poster_url)
            SELECT c.movielens_id, c.title, c.title, c.release_year, g.id,
                   c.description, c.description, c.creator, c.poster_url
            FROM model_catalog AS c
            JOIN LATERAL (
                SELECT id FROM genres WHERE name_en = c.genre OR name_ru = c.genre
                ORDER BY (name_en = c.genre) DESC, id LIMIT 1
            ) AS g ON TRUE
            ORDER BY c.movielens_id
            ON CONFLICT (movielens_id) DO NOTHING
        """).rowcount
        count = db.execute("""
            SELECT count(*) AS total FROM model_catalog JOIN movies USING (movielens_id)
        """).fetchone()["total"]
        if count != len(rows):
            raise RuntimeError(f"Imported {count} of {len(rows)} movies. The import was rolled back.")

    print(f"MovieLens catalog: {count} available, {inserted} added, {linked} matched to existing movies.")
