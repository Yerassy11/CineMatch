from typing import Annotated, Literal

from pydantic import BaseModel, Field

from .catalog import ClipSummary, MovieSummary
from .common import MAX_VIDEO_SECONDS, Input


class ProgressInput(Input):
    position_seconds: Annotated[int, Field(ge=0, le=MAX_VIDEO_SECONDS)]
    watched_ranges: Annotated[list[tuple[int, int]], Field(max_length=256)] = Field(default_factory=list)
    event: Literal["watch_start", "watch_complete"] | None = None


class SavedProgress(BaseModel):
    clip: ClipSummary
    position_seconds: int
    completed: bool
    updated_at: int


class Recommendations(BaseModel):
    mode: Literal["personal", "popular", "unavailable"]
    movies: list[MovieSummary]
