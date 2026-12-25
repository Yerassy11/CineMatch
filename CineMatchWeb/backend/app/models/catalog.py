from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from .common import MAX_VIDEO_SECONDS, Description, Input, RecordId, ShortText


MediaFilename = Annotated[
    str, StringConstraints(max_length=128, pattern=r"^[\p{L}\p{N}][\p{L}\p{N}_-]*\.mp4$")
]
CatalogKind = Literal["movie", "series"]
EpisodeIndex = Annotated[int, Field(ge=1, le=9999)]
PosterFilename = Annotated[
    str, StringConstraints(max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*\.(jpg|jpeg|png|webp)$")
]


class GenreInput(Input):
    name_en: ShortText
    name_ru: ShortText
    name_kk: ShortText | None = None


class MovieInput(Input):
    kind: CatalogKind = "movie"
    premium_only: bool = False
    creator: ShortText | None = None
    poster_filename: PosterFilename | None = None
    backdrop_filename: PosterFilename | None = None
    title_en: ShortText
    title_ru: ShortText
    description_en: Description
    description_ru: Description
    title_kk: ShortText | None = None
    description_kk: Description | None = None
    release_year: Annotated[int, Field(ge=1888, le=2100)] | None
    genre_id: RecordId


class ClipInput(Input):
    premium_only: bool = False
    is_trailer: bool = False
    season_number: EpisodeIndex | None = None
    episode_number: EpisodeIndex | None = None
    movie_id: RecordId
    title_en: ShortText
    title_ru: ShortText
    title_kk: ShortText | None = None
    filename: MediaFilename
    duration_seconds: Annotated[int, Field(ge=1, le=MAX_VIDEO_SECONDS)]


class AdminGenre(GenreInput):
    id: int


class AdminMovie(MovieInput):
    id: int


class AdminClip(ClipInput):
    id: int


class GenreSummary(BaseModel):
    id: int
    name: str


class MovieSummary(BaseModel):
    has_video: bool
    premium_only: bool = False
    kind: CatalogKind
    creator: str | None = None
    poster_url: str | None = None
    id: int
    title: str
    description: str
    release_year: int | None
    genre: GenreSummary


class ClipSummary(BaseModel):
    premium_only: bool
    is_trailer: bool = False
    season_number: int | None = None
    episode_number: int | None = None
    id: int
    movie_id: int
    title: str
    duration_seconds: int
    stream_url: str


class ClipDetail(ClipSummary):
    movie_kind: CatalogKind


class MovieDetail(MovieSummary):
    backdrop_url: str | None = None
    clips: list[ClipSummary]


class SearchResults(BaseModel):
    movies: list[MovieSummary]
    genres: list[GenreSummary]
    clips: list[ClipSummary]
