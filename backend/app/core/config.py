from functools import lru_cache
from typing import Literal

from pydantic import AnyHttpUrl, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = Field(default="RecruiterAI API", alias="APP_NAME")
    app_env: Literal["development", "staging", "production"] = Field(default="development", alias="APP_ENV")
    app_debug: bool = Field(default=True, alias="APP_DEBUG")
    app_host: str = Field(default="0.0.0.0", alias="APP_HOST")
    app_port: int = Field(default=8000, alias="APP_PORT")
    frontend_origin: AnyHttpUrl = Field(default="http://localhost:3000", alias="FRONTEND_ORIGIN")

    database_url: str = Field(default="", alias="DATABASE_URL")
    redis_url: str = Field(alias="REDIS_URL")

    jwt_issuer: str = Field(default="recruiterai", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="recruiterai-web", alias="JWT_AUDIENCE")
    jwt_access_secret: str = Field(alias="JWT_ACCESS_SECRET")
    jwt_refresh_secret: str = Field(alias="JWT_REFRESH_SECRET")
    jwt_access_ttl_seconds: int = Field(default=900, alias="JWT_ACCESS_TTL_SECONDS")
    jwt_refresh_ttl_seconds: int = Field(default=1_209_600, alias="JWT_REFRESH_TTL_SECONDS")
    cookie_secure: bool = Field(default=False, alias="COOKIE_SECURE")

    google_client_id: str = Field(default="", alias="GOOGLE_CLIENT_ID")
    google_client_secret: str = Field(default="", alias="GOOGLE_CLIENT_SECRET")
    github_client_id: str = Field(default="", alias="GITHUB_CLIENT_ID")
    github_client_secret: str = Field(default="", alias="GITHUB_CLIENT_SECRET")

    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    openai_model: str = Field(default="gpt-4o-mini", alias="OPENAI_MODEL")
    ai_low_cost_mode: bool = Field(default=True, alias="AI_LOW_COST_MODE")
    ai_interview_max_tokens: int = Field(default=180, alias="AI_INTERVIEW_MAX_TOKENS")
    ai_extraction_max_tokens: int = Field(default=220, alias="AI_EXTRACTION_MAX_TOKENS")
    ai_writer_max_tokens: int = Field(default=260, alias="AI_WRITER_MAX_TOKENS")
    ai_reviewer_max_tokens: int = Field(default=120, alias="AI_REVIEWER_MAX_TOKENS")

    firebase_service_account_json: str = Field(default="", alias="FIREBASE_SERVICE_ACCOUNT_JSON")
    firebase_service_account_path: str = Field(default="", alias="FIREBASE_SERVICE_ACCOUNT_PATH")
    firebase_project_id: str = Field(default="", alias="FIREBASE_PROJECT_ID")
    firebase_client_email: str = Field(default="", alias="FIREBASE_CLIENT_EMAIL")
    firebase_private_key: str = Field(default="", alias="FIREBASE_PRIVATE_KEY")
    firebase_client_id: str = Field(default="", alias="FIREBASE_CLIENT_ID")

    rate_limit_chat_per_minute: int = Field(default=30, alias="RATE_LIMIT_CHAT_PER_MINUTE")
    rate_limit_generic_per_minute: int = Field(default=120, alias="RATE_LIMIT_GENERIC_PER_MINUTE")
    max_payload_bytes: int = Field(default=65_536, alias="MAX_PAYLOAD_BYTES")


@lru_cache
def get_settings() -> Settings:
    return Settings()
