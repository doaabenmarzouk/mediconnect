
import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gateway_name: str = "MediConnect API Gateway"
    gateway_host: str = "0.0.0.0"
    gateway_port: int = 8090

    soap_url: str = "http://127.0.0.1:8081"
    rest_url: str = "http://127.0.0.1:8082"
    graphql_url: str = "http://127.0.0.1:8083"
    orchestrator_url: str = "http://127.0.0.1:8084"

    request_timeout: float = 10.0

    cors_origins_raw: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173"
    )

    # JWT configuration
    jwt_enabled: bool = False
    jwt_secret: str = "CHANGE_ME_BEFORE_ENABLING_JWT"
    jwt_algorithm: str = "HS256"
    jwt_role_claim: str = "role"

    log_level: str = "INFO"

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.cors_origins_raw.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
