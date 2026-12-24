"""CineMatch model for the backend: loads models/cinematch_1000.joblib (saved by notebook 04).

Hybrid of item-based CF, SVD, EASE, content-based and popularity, with a reason for every film.

    from ml.serving import CineMatchModel
    model = CineMatchModel.load("models/cinematch_1000.joblib")   # once, at API startup

    model.recommend(ratings={318: 5.0, 2571: 4.5, 296: 2.0})          # user with ratings (from DB), oldest -> newest
    model.recommend(favourite_movies=[1, 2571, 79132])                 # new user: favourite films
    model.recommend(favourite_genres=["Sci-Fi", "Thriller"])           # new user: genres only
    model.search("matrix")        # title search for the favourites picker
    model.popular(genre="Comedy") # no user data
    model.genres()                # all genres

Every recommendation is a dict:
    {"movieId", "title", "year", "genres", "poster_url", "score", "reason", "source"}
"""
from __future__ import annotations

from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import scipy.sparse as sp
from sklearn.preprocessing import normalize

RELEVANT = 4.0
COMPONENTS = ("cf", "svd", "ease", "content", "pop")


def _minmax(x: np.ndarray) -> np.ndarray:
    lo, hi = float(x.min()), float(x.max())
    return np.zeros_like(x, dtype=np.float32) if hi - lo < 1e-12 else ((x - lo) / (hi - lo)).astype(np.float32)


class CineMatchModel:
    def __init__(self, artifact: dict):
        self.catalog: pd.DataFrame = artifact["catalog"].reset_index(drop=True)
        self.X = artifact["X"].tocsr()
        self.S = artifact["S"].tocsr()
        self.V = np.asarray(artifact["V"], dtype=np.float32)          # SVD item factors
        self.V_unit = normalize(self.V)
        self.B = np.asarray(artifact["B"], dtype=np.float32) if "B" in artifact else None   # EASE weights
        self.svd_binary = bool(artifact["meta"].get("svd_binary", False))
        self.cf_half_life = float(artifact["meta"].get("cf_recency_half_life", 0) or 0)
        self.genre_encoder = artifact["genre_encoder"]
        self.n_genres = len(self.genre_encoder.classes_)
        self.pop = artifact["popularity"]
        self.meta = artifact["meta"]
        self.idx = {int(m): i for i, m in enumerate(self.catalog["movieId"])}
        self.titles = self.catalog["title"].tolist()
        self.genre_lists = self.catalog["genres"].tolist()
        people = lambda col: [[p.strip() for p in str(v).split("|") if p.strip() and str(v) != "nan"]
                              for v in self.catalog.get(col, [""] * len(self.catalog))]
        self.directors, self.cast = people("director"), people("cast")
        self.warm = {c: float(self.meta["weights_warm"].get(c, 0.0)) for c in COMPONENTS}
        self.cold = {c: float(self.meta["weights_cold"].get(c, 0.0)) for c in COMPONENTS}
        self.min_warm = int(self.meta.get("min_ratings_for_warm", 10))

    @classmethod
    def load(cls, path: str | Path = "models/cinematch_1000.joblib") -> "CineMatchModel":
        return cls(joblib.load(path))

    # ---------------- recommendations ----------------
    def recommend(self, ratings: dict[int, float] | None = None,
                  favourite_movies: list[int] | None = None,
                  favourite_genres: list[str] | None = None,
                  k: int = 10, exclude: list[int] | None = None) -> list[dict]:
        favourite_genres = [g for g in favourite_genres or [] if g in set(self.genre_encoder.classes_)]
        rated = {int(m): float(r) for m, r in (ratings or {}).items()}
        for m in favourite_movies or []:
            rated.setdefault(int(m), 5.0)                # a favourite counts as liked
        known = [m for m in rated if m in self.idx]
        seen = {self.idx[m] for m in set(rated) | set(exclude or []) if m in self.idx}

        if not known:
            if favourite_genres:
                g = _minmax(self._genre_scores(favourite_genres))
                score = 0.5 * g + 0.5 * _minmax(self.pop["scores"])
                return self._format(score, seen, k, lambda i: (self._genre_reason(i, favourite_genres), "content"))
            return self.popular(k=k, exclude=list(exclude or []) + list(rated))

        cols = np.array([self.idx[m] for m in known])
        vals = np.array([rated[m] for m in known], dtype=np.float32)
        c = vals - vals.mean()
        if np.allclose(c, 0):
            c = np.ones_like(vals)
        user = sp.csr_matrix((c, (np.zeros(len(cols), int), cols)), shape=(1, len(self.idx)))
        watched = sp.csr_matrix((np.ones(len(cols), np.float32), (np.zeros(len(cols), int), cols)),
                                shape=(1, len(self.idx)))

        cf_user = user
        if self.cf_half_life and len(known) >= self.min_warm:      # newer ratings weigh more
            age = np.arange(len(known))[::-1]
            cf_user = user.multiply(sp.csr_matrix(
                (np.power(0.5, age / self.cf_half_life).astype(np.float32), (np.zeros(len(cols), int), cols)),
                shape=(1, len(self.idx)))).tocsr()
        parts = {
            "cf": _minmax((cf_user @ self.S.T).toarray().ravel()),
            "svd": _minmax(np.asarray((watched if self.svd_binary else user) @ self.V).ravel() @ self.V.T),
            "ease": (_minmax(np.asarray(watched @ self.B).ravel()) if self.B is not None
                     else np.zeros(len(self.idx), dtype=np.float32)),
            "content": _minmax((normalize(user @ self.X) @ self.X.T).toarray().ravel()),
            "pop": self.pop["prior"],
        }
        w = self.warm if len(known) >= self.min_warm else self.cold
        score = sum(w[c] * parts[c] for c in COMPONENTS)
        if favourite_genres:
            score = 0.8 * score + 0.2 * _minmax(self._genre_scores(favourite_genres))
        liked = [self.idx[m] for m in known if rated[m] >= RELEVANT] or list(cols)
        return self._format(score, seen, k, lambda i: self._explain(i, liked, parts, w))

    def popular(self, k: int = 10, genre: str | None = None, exclude: list[int] | None = None) -> list[dict]:
        score = self.pop["scores"].astype(np.float64).copy()
        if genre:
            score[[genre not in g for g in self.genre_lists]] = -np.inf
        seen = {self.idx[m] for m in exclude or [] if m in self.idx}
        return self._format(score, seen, k, lambda i: (self._pop_reason(i), "pop"))

    # ---------------- catalogue ----------------
    def search(self, query: str, limit: int = 10) -> list[dict]:
        q = query.strip().lower()
        if not q:
            return []
        hit = self.catalog[self.catalog["title"].str.lower().str.contains(q, regex=False)]
        hit = hit.sort_values("rating_count", ascending=False).head(limit)
        return [self._movie(i) for i in hit.index]

    def movie(self, movie_id: int) -> dict | None:
        i = self.idx.get(int(movie_id))
        return None if i is None else {**self._movie(i), "overview": self.catalog.at[i, "overview"],
                                       "director": self.catalog.at[i, "director"]}

    def genres(self) -> list[str]:
        return sorted({g for gs in self.genre_lists for g in gs})

    # ---------------- internals ----------------
    def _genre_scores(self, genres: list[str]) -> np.ndarray:
        """Cosine between movies and a vector that has only the chosen genres switched on."""
        known = [g for g in genres if g in set(self.genre_encoder.classes_)]
        if not known:
            return np.zeros(len(self.idx), dtype=np.float32)
        g = normalize(self.genre_encoder.transform([known]).astype(np.float32))
        q = normalize(sp.hstack([g, sp.csr_matrix((1, self.X.shape[1] - self.n_genres))]).tocsr())
        return (self.X @ q.T).toarray().ravel()

    def _explain(self, i: int, liked: list[int], parts: dict, w: dict) -> tuple[str, str]:
        contrib = {c: w[c] * parts[c][i] for c in COMPONENTS}
        for source in sorted(contrib, key=contrib.get, reverse=True):
            if source == "ease" and self.B is not None:
                w_from = self.B[liked, i]
                if w_from.max(initial=0) > 0:
                    return f"People who watched {self.titles[liked[int(w_from.argmax())]]} often watch this too", "ease"
            elif source == "svd":
                sims = self.V_unit[liked] @ self.V_unit[i]
                if sims.max(initial=0) > 0:
                    return f"Fans of {self.titles[liked[int(sims.argmax())]]} tend to enjoy this too", "svd"
            elif source == "cf":
                sims = self.S[i, liked].toarray().ravel()
                if sims.max(initial=0) > 0:
                    return f"Viewers who liked {self.titles[liked[int(sims.argmax())]]} also loved this", "cf"
            elif source == "content":
                sims = (self.X[liked] @ self.X[i].T).toarray().ravel()
                if sims.max(initial=0) > 0:
                    j = liked[int(sims.argmax())]
                    same_dir = [d for d in self.directors[i] if d in self.directors[j]]
                    same_cast = [c for c in self.cast[i] if c in self.cast[j]]
                    common = [g for g in self.genre_lists[i] if g in self.genre_lists[j]][:2]
                    if same_dir:
                        why = f"same director ({same_dir[0]})"
                    elif same_cast:
                        why = f"also stars {same_cast[0]}"
                    elif common:
                        why = f"shares its {' / '.join(common).lower()} genre"
                    else:
                        why = "has a similar story and style"
                    return f"Because you liked {self.titles[j]}: {why}", "content"
            else:
                return self._pop_reason(i), "pop"
        return self._pop_reason(i), "pop"

    def _pop_reason(self, i: int) -> str:
        return f"Popular and highly rated: {int(self.pop['counts'][i]):,} ratings"

    def _genre_reason(self, i: int, genres: list[str]) -> str:
        common = [g for g in self.genre_lists[i] if g in genres][:2] or genres[:2]
        return f"Matches your favourite genres: {', '.join(common)}"

    def _movie(self, i: int) -> dict:
        r = self.catalog.iloc[i]
        return {"movieId": int(r.movieId), "title": r.title,
                "year": None if pd.isna(r.year) else int(r.year),
                "genres": list(r.genres), "poster_url": r.poster_url or None}

    def _format(self, score: np.ndarray, seen: set[int], k: int, reason_fn) -> list[dict]:
        s = np.asarray(score, dtype=np.float64).copy()
        s[list(seen)] = -np.inf
        k = min(k, int(np.isfinite(s).sum()))
        if k <= 0:
            return []
        top = np.argpartition(-s, k - 1)[:k]
        top = top[np.argsort(-s[top], kind="stable")]
        best = s[top[0]] if s[top[0]] > 0 else 1.0
        out = []
        for i in top:
            reason, source = reason_fn(int(i))
            out.append({**self._movie(int(i)), "score": round(float(s[i] / best), 3),
                        "reason": reason, "source": source})
        return out
