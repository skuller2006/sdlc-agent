"""Application configuration using pydantic-settings."""
from __future__ import annotations

import json
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://sdlc_user:sdlc_pass@localhost:5432/sdlc_db"

    # JWT
    SECRET_KEY: str = "dev-secret-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # OpenAI — empty string triggers mock mode
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = ""
    OPENAI_JSON_MODE: bool = True
    OPENAI_MODEL: str = "gpt-4o"
    OPENAI_TEMPERATURE: float = 0.3
    OPENAI_MAX_TOKENS: int = 8000

    # File uploads
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_MB: int = 20

    # CORS
    CORS_ORIGINS: str = '["http://localhost:5173","http://localhost:3000"]'

    # App
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    SEED_DEMO_ADMIN: bool = False

    def model_post_init(self, __context):
        if self.APP_ENV.lower() == "production":
            if len(self.SECRET_KEY) < 32 or self.SECRET_KEY.startswith("dev-secret"):
                raise ValueError("Production requires a non-default SECRET_KEY of at least 32 characters")
            if self.SEED_DEMO_ADMIN:
                raise ValueError("Demo administrator seeding is disabled in production")

    @property
    def cors_origins_list(self) -> List[str]:
        try:
            return json.loads(self.CORS_ORIGINS)
        except Exception:
            return ["http://localhost:5173"]

    @property
    def ai_mock_mode(self) -> bool:
        """True when no real OpenAI key is supplied."""
        return not (self.OPENAI_API_KEY.strip() or self.OPENAI_BASE_URL.strip())


settings = Settings()
