from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND = Path(__file__).resolve().parents[2]
DEMO_MEDIA = BACKEND / "demo_media"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="KINOLOG_", env_file=BACKEND / ".env", extra="ignore", hide_input_in_errors=True,
    )

    database_url: SecretStr | None = None
    media_dir: Path = BACKEND / "data" / "media"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    openai_api_key: SecretStr | None = None
    openai_model: str = "gpt-5.4-mini"


@lru_cache
def settings() -> Settings:
    return Settings()
