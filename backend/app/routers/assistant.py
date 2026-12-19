from fastapi import APIRouter

from ..core.localization import Locale
from ..core.security import CurrentUser
from ..db.connection import Db
from ..models.assistant import AssistantReply, AssistantRequest
from ..services.assistant import catalog_candidates, recommend


router = APIRouter(prefix="/assistant", tags=["Assistant"])


@router.post("/chat")
def chat(data: AssistantRequest, db: Db, user: CurrentUser, lang: Locale) -> AssistantReply:
    candidates = catalog_candidates(db, data.message, lang)
    db.commit()
    return recommend(data.message, lang, candidates)
