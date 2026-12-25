import joblib
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.preprocessing import normalize


def minmax(scores):
    spread = np.ptp(scores)
    return (scores - scores.min()) / spread if spread > 1e-12 else np.zeros_like(scores)


class CineMatchV5:
    def __init__(self, artifact_path):
        artifact = joblib.load(artifact_path)
        self.meta = artifact["meta"]
        if self.meta["version"] != 5:
            raise ValueError("Expected CineMatch model version 5.")
        self.movie_ids = artifact["catalog"]["movieId"].to_numpy()
        self.index = {int(movie_id): col for col, movie_id in enumerate(self.movie_ids)}
        self.content = artifact["X"]
        self.similar = artifact["S"]
        self.svd = artifact["V"]
        self.ease = artifact["B"]
        self.rp3 = artifact["W_rp3"]
        self.popularity = artifact["popularity"]
        self.als = artifact["als"]
        self.als_base = self.als["YtY"] + self.als["reg"] * np.eye(self.als["factors"], dtype=np.float32)

    def content_scores(self, profile):
        return (normalize(profile @ self.content) @ self.content.T).toarray().ravel()

    def als_scores(self, profile):
        indices = np.flatnonzero(profile > 0)
        if not len(indices):
            return np.zeros(len(self.index), dtype=np.float32)
        factors = self.als["Y"][indices]
        confidence = self.als["alpha"] * profile[indices]
        user = np.linalg.solve(self.als_base + (factors.T * (confidence - 1)) @ factors, factors.T @ confidence)
        return self.als["Y"] @ user

    def rank(self, preferences: dict[int, tuple[float, bool]], available: set[int], limit: int):
        known = [(self.index[movie_id], rating, explicit) for movie_id, (rating, explicit) in preferences.items()
                 if movie_id in self.index]
        has_taste = any(rating >= self.meta["positive_threshold"] or not explicit for _, rating, explicit in known)
        scores = self.taste_scores(known) if has_taste else self.popularity["scores"]
        candidates = available.difference(preferences).intersection(self.index)
        ordered = sorted(candidates, key=lambda movie_id: (-scores[self.index[movie_id]], self.index[movie_id]))
        return ordered[:limit], has_taste

    def taste_scores(self, known):
        cols = np.array([col for col, _, _ in known])
        ratings = np.array([rating for _, rating, _ in known], dtype=np.float32)
        explicit = np.array([explicit for _, _, explicit in known])
        threshold = self.meta["positive_threshold"]
        positive = ratings >= threshold
        age = np.arange(len(ratings) - 1, -1, -1)
        warm = len(known) >= self.meta["min_ratings_for_warm"]
        seeds = not warm and positive.all()

        def sparse(values):
            return csr_matrix((values, (np.zeros_like(cols), cols)), shape=(1, len(self.index)))

        def decay(component):
            half_life = self.meta["profile_half_lives"][component]
            return np.power(0.5, age / half_life).astype(np.float32) if warm and half_life else 1.0

        weak_scores = self.content_scores(sparse(np.where(~explicit & ~positive, ratings - 2.5, 0) * decay("content")))
        if not positive.any():
            return minmax(weak_scores)

        centered = ratings - ratings.mean()
        if seeds or np.abs(centered).sum() < 1e-6:
            centered = np.ones_like(ratings)
        weighted = positive.astype(np.float32) if seeds else np.where(positive, 1 + 2 * (ratings - threshold), 0)
        svd_profile = positive * decay("svd")
        als_profile = np.zeros(len(self.index), dtype=np.float32)
        als_profile[cols] = weighted * decay("als")
        parts = {
            "cf": (sparse(centered * decay("cf")) @ self.similar.T).toarray().ravel(),
            "svd": (svd_profile @ self.svd[cols]) @ self.svd.T,
            "ease": (positive * decay("ease")) @ self.ease[cols],
            "content": self.content_scores(sparse(weighted * decay("content"))),
            "als": self.als_scores(als_profile),
            "rp3": (sparse(positive * decay("rp3")) @ self.rp3).toarray().ravel(),
        }
        weights = self.meta["weights_warm" if warm else "weights_cold"]
        scores = weights["pop"] * self.popularity["prior"]
        for name, part in parts.items():
            if np.ptp(part) < 1e-12:
                part = self.popularity["scores"]
            scores = scores + weights[name] * minmax(part)
        if np.ptp(weak_scores) > 1e-12:
            scores = 0.9 * scores + 0.1 * minmax(weak_scores)
        return scores
