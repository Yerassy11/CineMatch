from fastapi import APIRouter

from ..core.config import settings
from ..core.localization import ApiError, Locale
from ..core.rate_limit import consume_limit
from ..core.security import CurrentUser
from ..db.connection import Pool
from ..models.assistant import AssistantReply, AssistantRequest
from ..services.assistant import catalog_candidates, recommend


router = APIRouter(prefix="/assistant", tags=["Assistant"])


@router.post("/chat")
async def chat(data: AssistantRequest, user: CurrentUser, lang: Locale, pool: Pool) -> AssistantReply:
    secret = settings().openai_api_key
    api_key = secret.get_secret_value().strip() if secret else ""
    if not api_key:
        raise ApiError(503, "assistant_not_configured")
    async with pool.connection() as db:
        await consume_limit(db, "assistant_user", str(user["id"]), maximum=20, seconds=3600)
        candidates = await catalog_candidates(db, data.message, lang)
    return await recommend(data.message, lang, candidates, api_key)
