from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from .common import Description, Input, RecordId, ShortText


MediaFilename = Annotated[
    str, StringConstraints(max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*\.mp4$")
]
CatalogKind = Literal["movie", "series"]
PosterFilename = Annotated[
    str, StringConstraints(max_length=128, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*\.(jpg|jpeg|png|webp)$")
]


class GenreInput(Input):
    name_en: ShortText
    name_ru: ShortText
    name_kk: ShortText | None = None


class MovieInput(Input):
    kind: CatalogKind = "movie"
    poster_filename: PosterFilename | None = None
    title_en: ShortText
    title_ru: ShortText
    description_en: Description
    description_ru: Description
    title_kk: ShortText | None = None
    description_kk: Description | None = None
    release_year: Annotated[int, Field(ge=1888, le=2100)]
    genre_id: RecordId


class ClipInput(Input):
    premium_only: bool = False
    movie_id: RecordId
    title_en: ShortText
    title_ru: ShortText
    title_kk: ShortText | None = None
    filename: MediaFilename
    duration_seconds: Annotated[int, Field(ge=1, le=180)]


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
    kind: CatalogKind
    poster_url: str | None = None
    id: int
    title: str
    description: str
    release_year: int
    genre: GenreSummary


class ClipSummary(BaseModel):
    premium_only: bool
    id: int
    movie_id: int
    title: str
    duration_seconds: int
    stream_url: str


class MovieDetail(MovieSummary):
    clips: list[ClipSummary]


class SearchResults(BaseModel):
    movies: list[MovieSummary]
    genres: list[GenreSummary]
    clips: list[ClipSummary]
