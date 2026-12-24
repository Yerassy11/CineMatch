from typing import Annotated

from pydantic import BaseModel, StringConstraints

from .common import Input


class AssistantRequest(Input):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class AssistantReply(BaseModel):
    answer: str
    movie_ids: list[int]
