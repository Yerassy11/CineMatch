from psycopg.rows import DictRow

from ..models.catalog import ClipSummary, GenreSummary, MovieSummary
from ..models.common import Language


MOVIE_SELECT = """
    SELECT movies.*, EXISTS (SELECT 1 FROM clips WHERE clips.movie_id = movies.id) AS has_video,
           genres.name_en AS genre_en, genres.name_ru AS genre_ru, genres.name_kk AS genre_kk
    FROM movies JOIN genres ON movies.genre_id = genres.id
"""
CLIP_PREMIUM = "(clips.premium_only OR movies.premium_only)"
CLIP_SELECT = f"""
    SELECT clips.*, {CLIP_PREMIUM} AS effective_premium, movies.kind AS movie_kind
    FROM clips JOIN movies ON movies.id = clips.movie_id
"""


def localized(row: DictRow, field: str, lang: Language) -> str:
    return row[f"{field}_{lang}"] or row[f"{field}_ru"]


def movie_summary(row: DictRow, lang: Language) -> MovieSummary:
    poster_url = row["catalog_poster_url"]
    if row["poster_filename"]:
        poster_url = f"/api/v1/movies/{row['id']}/poster"
    return MovieSummary(
        has_video=row["has_video"],
        premium_only=row["premium_only"],
        kind=row["kind"], poster_url=poster_url,
        id=row["id"], title=localized(row, "title", lang), description=localized(row, "description", lang),
        release_year=row["release_year"],
        creator=row["creator"],
        genre=GenreSummary(id=row["genre_id"], name=localized(row, "genre", lang)),
    )


def clip_summary(row: DictRow, lang: Language) -> ClipSummary:
    return ClipSummary(
        premium_only=row["effective_premium"],
        is_trailer=row["is_trailer"],
        season_number=row["season_number"],
        episode_number=row["episode_number"],
        id=row["id"], movie_id=row["movie_id"], title=localized(row, "title", lang),
        duration_seconds=row["duration_seconds"],
        stream_url=f"/api/v1/clips/{row['id']}/stream",
    )
