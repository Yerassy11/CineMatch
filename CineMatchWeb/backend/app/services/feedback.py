from ..db.connection import AsyncDb


def implicit_rating(progress: float, favorite: bool, watchlist: bool) -> float | None:
    if favorite:
        return 5.0
    if progress >= 0.9:
        return 4.5
    if progress >= 0.7:
        return 4.0
    if watchlist:
        return 3.5
    if progress >= 0.3:
        return 3.0
    return None


async def movie_preferences(db: AsyncDb, user_id: int) -> dict[int, tuple[float, bool]]:
    rows = await db.execute(
        """WITH signals AS (
            SELECT movie_id, rating, FALSE AS favorite, FALSE AS watchlist,
                   0.0 AS coverage, updated_at AS happened_at
            FROM ratings WHERE user_id = %(user)s AND rating IS NOT NULL
            UNION ALL
            SELECT movie_id, NULL, TRUE, FALSE, 0.0, added_at FROM favorites WHERE user_id = %(user)s
            UNION ALL
            SELECT movie_id, NULL, FALSE, TRUE, 0.0, added_at FROM watchlist WHERE user_id = %(user)s
            UNION ALL
            SELECT clips.movie_id, NULL, FALSE, FALSE, played.coverage,
                   COALESCE(progress.watched_at, to_timestamp(progress.updated_at))
            FROM progress JOIN clips ON clips.id = progress.clip_id
            CROSS JOIN LATERAL (
                SELECT sum(upper(span) - lower(span)) / (1000.0 * clips.duration_seconds) AS coverage
                FROM unnest(progress.watched_ranges * int4multirange(int4range(0, clips.duration_seconds * 1000))) AS span
            ) AS played
            WHERE progress.user_id = %(user)s AND NOT clips.is_trailer AND played.coverage >= 0.3
        )
        SELECT movielens_id, max(rating) AS rating, bool_or(favorite) AS favorite,
               bool_or(watchlist) AS watchlist, max(coverage) AS coverage
        FROM signals JOIN movies ON movies.id = signals.movie_id
        WHERE movielens_id IS NOT NULL AND kind = 'movie'
        GROUP BY movielens_id ORDER BY max(happened_at), movielens_id""",
        {"user": user_id},
    )
    preferences = {}
    async for row in rows:
        explicit = row["rating"] is not None
        rating = row["rating"] / 2 if explicit else implicit_rating(
            float(row["coverage"]), row["favorite"], row["watchlist"],
        )
        if rating is not None:
            preferences[row["movielens_id"]] = (rating, explicit)
    return preferences
