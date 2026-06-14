from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # LLM provider — anthropic | gemini | groq | openrouter
    llm_provider: str = "anthropic"

    # API keys — only the one matching llm_provider is required
    anthropic_api_key: Optional[str] = None
    gemini_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None
    openrouter_api_key: Optional[str] = None

    # Optional model override (uses provider default if not set)
    llm_model: Optional[str] = None

    # Infrastructure
    database_url: str = "pglite://local"
    redis_url: str = "redis://localhost:6379"
    kafka_brokers: str = "localhost:9092"
    api_gateway_url: str = "http://localhost:4000"
    internal_secret: str = "dev-internal-secret"
    environment: str = "development"
    log_level: str = "INFO"

    # Agent settings
    max_tokens: int = 4096
    max_agent_iterations: int = 10

    class Config:
        env_file = ".env.local"
        extra = "ignore"


settings = Settings()
