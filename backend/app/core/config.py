from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    PROJECT_NAME: str = "Centro de Gestión de Proyectos"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "your-super-secret-key-here"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 días

    FIRST_SUPERUSER: str = "admin@medellin.gov.co"
    FIRST_SUPERUSER_PASSWORD: str = "admin123"

    # Firebase
    FIREBASE_SERVICE_ACCOUNT: str = "firebase-service-account.json"
    FIREBASE_PROJECT_ID: str = "gjd-monitor-v2-0"

    # Gemini API (para narrativa de logros)
    GEMINI_API_KEY: str = "AIzaSyBFGP6Fzp-T-dm8WxMqST9ZCQ8RZX7CkkU"

    # Plane API
    PLANE_BASE_URL: str = ""
    PLANE_API_KEY: str = ""
    PLANE_WORKSPACE_SLUG: str = ""
    PLANE_PROJECT_ID: str = ""

    class Config:
        case_sensitive = True
        env_file = (".env", "../.env")
        extra = "ignore"


settings = Settings()
