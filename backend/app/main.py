from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging
import uuid

from app.core.config import settings
from app.api.v1.api import api_router
from app.db.firestore import init_firestore
from app.repositories.plane import SystemConfigRepository, UserRepository
from app.models.user import User, UserRole
from app.core.security import get_password_hash

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Iniciando GJD Monitor — conectando con Firestore...")

    db = init_firestore()

    # Sembrar config de Plane si no existe
    config_repo = SystemConfigRepository(db)
    try:
        if not config_repo.get_all():
            logger.info("🌱 Sembrando configuración inicial desde .env...")
            for key, value, desc in [
                ("PLANE_BASE_URL", settings.PLANE_BASE_URL, "URL base de Plane"),
                ("PLANE_API_KEY", settings.PLANE_API_KEY, "API Key de Plane"),
                ("PLANE_WORKSPACE_SLUG", settings.PLANE_WORKSPACE_SLUG, "Workspace Slug"),
                ("PLANE_PROJECT_ID", settings.PLANE_PROJECT_ID, "Project ID"),
            ]:
                if value:
                    config_repo.set_config(key, value, desc)
            logger.info("✅ Configuración sembrada.")
    except Exception as e:
        logger.error(f"❌ Error sembrando configuración: {e}")

    # Sembrar / sincronizar usuario administrador
    user_repo = UserRepository(db)
    try:
        admin_email = settings.FIRST_SUPERUSER.strip()
        admin_password = settings.FIRST_SUPERUSER_PASSWORD.strip()
        existing = user_repo.get_by_email(admin_email)
        if not existing:
            logger.info(f"🌱 Creando usuario administrador: {admin_email}...")
            admin = User(
                id=str(uuid.uuid4()),
                email=admin_email,
                hashed_password=get_password_hash(admin_password),
                full_name="Administrador del Sistema",
                role=UserRole.ADMIN,
                is_active=True,
            )
            user_repo.create_or_update(admin)
            logger.info("✅ Administrador creado.")
        else:
            logger.info(f"🔄 Sincronizando contraseña de {admin_email}...")
            existing_updated = existing.model_copy(
                update={"hashed_password": get_password_hash(admin_password)}
            )
            user_repo.create_or_update(existing_updated)
            logger.info("✅ Contraseña sincronizada.")
    except Exception as e:
        logger.error(f"❌ Error sembrando usuario: {e}")

    yield
    logger.info("🛑 GJD Monitor apagado.")


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
def read_root():
    return {"status": "online", "project": settings.PROJECT_NAME}
