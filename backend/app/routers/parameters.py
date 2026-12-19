from typing import Annotated

from fastapi import Path, Query

from ..models.common import MAX_DB_INTEGER


PathId = Annotated[int, Path(gt=0, le=MAX_DB_INTEGER)]
PageSize = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=MAX_DB_INTEGER)]
