from psycopg.rows import DictRow

from ..models.catalog import ClipSummary, GenreSummary, MovieSummary
from ..models.common import Language


MOVIE_SELECT = """
    SELECT movies.*, EXISTS (SELECT 1 FROM clips WHERE clips.movie_id = movies.id) AS has_video,
           genres.name_en AS genre_en, genres.name_ru AS genre_ru, genres.name_kk AS genre_kk
    FROM movies JOIN genres ON movies.genre_id = genres.id
"""


def localized(row: DictRow, field: str, lang: Language) -> str:
    return row[f"{field}_{lang}"] or row[f"{field}_ru"]


def movie_summary(row: DictRow, lang: Language) -> MovieSummary:
    return MovieSummary(
        has_video=row["has_video"],
        kind=row["kind"], poster_url=f"/api/v1/movies/{row['id']}/poster" if row["poster_filename"] else None,
        id=row["id"], title=localized(row, "title", lang), description=localized(row, "description", lang),
        release_year=row["release_year"],
        creator=row["creator"],
        genre=GenreSummary(id=row["genre_id"], name=localized(row, "genre", lang)),
    )


def clip_summary(row: DictRow, lang: Language) -> ClipSummary:
    return ClipSummary(
        premium_only=row["premium_only"],
        is_trailer=row["is_trailer"],
        id=row["id"], movie_id=row["movie_id"], title=localized(row, "title", lang),
        duration_seconds=row["duration_seconds"],
        stream_url=f"/api/v1/clips/{row['id']}/stream",
    )
