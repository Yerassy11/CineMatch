from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

from .accounts import ProfileAppearance, ProfileTheme
from .catalog import MovieSummary
from .common import Input
from .friends import PublicUser


class SharedProfile(PublicUser, ProfileAppearance):
    bio: str
    theme: ProfileTheme


class ProfileOverview(BaseModel):
    friends: int
    watched: int
    watchlist: int
    suggestions: list[PublicUser]


class FeedbackInput(Input):
    rating: Annotated[int, Field(ge=1, le=10, strict=True)] | None = None
    comment: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^[^\x00]*$")] = ""


class FeedbackEntry(FeedbackInput):
    movie: MovieSummary


class MovieComment(BaseModel):
    author: PublicUser
    comment: str
    updated_at: datetime
