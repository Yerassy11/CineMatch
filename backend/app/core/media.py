from pathlib import Path

from .config import DEMO_MEDIA, settings
from .localization import ApiError


POSTER_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}


def find_media(filename: str) -> Path:
    for directory in (DEMO_MEDIA, settings().media_dir):
        directory = directory.resolve()
        path = (directory / filename).resolve()
        if path.parent == directory and path.is_file():
            return path
    raise ApiError(404, "media_not_found")


def find_poster(filename: str) -> Path:
    directory = (settings().media_dir / "posters").resolve()
    path = (directory / filename).resolve()
    if path.parent != directory or path.suffix not in POSTER_TYPES or not path.is_file():
        raise ApiError(404, "poster_not_found")
    return path
