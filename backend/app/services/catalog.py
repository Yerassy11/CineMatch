from psycopg.rows import DictRow

from ..models.catalog import ClipSummary, GenreSummary, MovieSummary
from ..models.common import Language


MOVIE_SELECT = """
    SELECT movies.*, genres.name_en AS genre_en, genres.name_ru AS genre_ru
    FROM movies JOIN genres ON movies.genre_id = genres.id
"""


def movie_summary(row: DictRow, lang: Language) -> MovieSummary:
    return MovieSummary(
        id=row["id"], title=row[f"title_{lang}"], description=row[f"description_{lang}"],
        release_year=row["release_year"],
        genre=GenreSummary(id=row["genre_id"], name=row[f"genre_{lang}"]),
    )


def clip_summary(row: DictRow, lang: Language) -> ClipSummary:
    return ClipSummary(
        premium_only=row["premium_only"],
        id=row["id"], movie_id=row["movie_id"], title=row[f"title_{lang}"],
        duration_seconds=row["duration_seconds"],
        stream_url=f"/api/v1/clips/{row['id']}/stream",
    )
