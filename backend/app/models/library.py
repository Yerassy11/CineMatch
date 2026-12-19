from typing import Annotated

from pydantic import BaseModel, Field

from .catalog import ClipSummary
from .common import Input


class ProgressInput(Input):
    position_seconds: Annotated[int, Field(ge=0, le=180)]


class SavedProgress(BaseModel):
    clip: ClipSummary
    position_seconds: int
    completed: bool
    updated_at: int
