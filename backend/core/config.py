from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    app_env: str = "development"
    debug: bool = False
    allowed_origins: list[str] = ["http://localhost:3000"]
    supabase_url: str
    supabase_service_key: str
    r2_access_key_id: str
    r2_secret_access_key: str
    r2_bucket_name: str
    r2_endpoint_url: str
    r2_public_url: str
    redis_url: str = "redis://localhost:6379/0"
    deepface_model: str = "Facenet512"
    deepface_detector: str = "retinaface"
    deepface_enforce_detection: bool = True
    default_match_threshold: float = 0.62
    default_match_limit: int = 20
    admin_api_key: str = "changeme"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

@lru_cache
def get_settings() -> Settings:
    return Settings()

settings = get_settings()
