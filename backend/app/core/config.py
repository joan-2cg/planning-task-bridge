from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    # API CONFIG
    PROJECT_NAME: str = "Centro de Gestión de Proyectos"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "your-super-secret-key-here"  # Cambiar en producción
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 días
    
    # FIRST USER (Se cargan del .env)
    FIRST_SUPERUSER: str = "admin@medellin.gov.co"
    FIRST_SUPERUSER_PASSWORD: str = "admin123"

    # DATABASE
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "plane_monitor"
    DATABASE_URL: Optional[str] = None

    # PLANE API (Se cargan del .env)
    PLANE_BASE_URL: str = ""
    PLANE_API_KEY: str = ""
    PLANE_WORKSPACE_SLUG: str = ""
    PLANE_PROJECT_ID: str = ""

    # REDIS
    REDIS_URL: str = "redis://localhost:6379/0"

    class Config:
        case_sensitive = True
        env_file = (".env", "../.env")
        extra = "ignore"

    def get_database_url(self) -> str:
        if self.DATABASE_URL:
            # Reemplazar postgres:// por postgresql:// si es necesario (común en algunas plataformas)
            return self.DATABASE_URL.replace("postgres://", "postgresql://")
        return f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_SERVER}/{self.POSTGRES_DB}"

settings = Settings()
