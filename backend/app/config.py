from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "PulseRadar API"
    app_version: str = "1.0.0"

    database_url: str = "sqlite+aiosqlite:///./pulseradar.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cors_origin_regex: str = ""
    default_topics: str = "Inteligencia Artificial,Criptomonedas,Economía,Fútbol"

    rss_poll_interval_seconds: int = Field(default=45, ge=10, le=3600)
    rss_max_items_per_feed: int = Field(default=12, ge=1, le=50)

    simulation_interval_seconds: float = Field(default=2.0, ge=0.5, le=30.0)

    alert_window_size: int = Field(default=20, ge=5, le=200)
    alert_negative_threshold: float = Field(default=0.60, ge=0.1, le=1.0)

    nlp_provider: str = "local"  # "local" | "openai"
    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = Field(default=8.0, ge=1.0, le=60.0)

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [
            o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()
        ]
        return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def default_topic_list(self) -> List[str]:
        return [t.strip() for t in self.default_topics.split(",") if t.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
