from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND = Path(__file__).resolve().parents[2]
DEMO_MEDIA = BACKEND / "demo_media"


def setting_names(name: str) -> AliasChoices:
    return AliasChoices(f"CINEMATCH_{name}", f"KINOLOG_{name}")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND / ".env", extra="ignore", hide_input_in_errors=True, populate_by_name=True,
    )

    database_url: SecretStr | None = Field(None, validation_alias=setting_names("DATABASE_URL"))
    media_dir: Path = Field(BACKEND / "data" / "media", validation_alias=setting_names("MEDIA_DIR"))
    cors_origins: str = Field(
        "http://localhost:5173,http://127.0.0.1:5173", validation_alias=setting_names("CORS_ORIGINS"),
    )
    openai_api_key: SecretStr | None = Field(None, validation_alias=setting_names("OPENAI_API_KEY"))
    openai_model: str = Field("gpt-5.4-mini", validation_alias=setting_names("OPENAI_MODEL"))


@lru_cache
def settings() -> Settings:
    return Settings()
