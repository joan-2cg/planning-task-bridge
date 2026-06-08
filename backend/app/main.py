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

    # Sincronizar config de Plane desde .env → Firestore en cada arranque.
    # Esto garantiza que un token actualizado en .env siempre se aplique.
    # El endpoint PATCH /config/plane puede sobrescribir valores individuales después.
    config_repo = SystemConfigRepository(db)
    try:
        plane_env_config = [
            ("PLANE_BASE_URL",       settings.PLANE_BASE_URL,       "URL base de Plane"),
            ("PLANE_API_KEY",        settings.PLANE_API_KEY,        "API Key de Plane"),
            ("PLANE_WORKSPACE_SLUG", settings.PLANE_WORKSPACE_SLUG, "Workspace Slug"),
            ("PLANE_PROJECT_ID",     settings.PLANE_PROJECT_ID,     "Project ID"),
        ]
        for key, value, desc in plane_env_config:
            if value:
                config_repo.set_config(key, value, desc)
        logger.info("✅ Config de Plane sincronizada desde .env a Firestore.")
    except Exception as e:
        logger.error(f"❌ Error sincronizando config de Plane: {e}")

    # Validar conexión con Plane al arrancar
    try:
        from app.services.plane_client import plane_client
        plane_client.reconfigure(
            base_url=settings.PLANE_BASE_URL,
            api_key=settings.PLANE_API_KEY,
            workspace_slug=settings.PLANE_WORKSPACE_SLUG,
            project_id=settings.PLANE_PROJECT_ID,
        )
        auth_result = await plane_client.test_auth()
        if auth_result["authenticated"]:
            logger.info(f"✅ [PLANE] Conectado correctamente usando header: {auth_result['working_method']}")
        else:
            logger.error(
                "❌ [PLANE] No se pudo autenticar con ningún método. "
                f"Token usado: {auth_result['token_masked']}. "
                "Verifica PLANE_API_KEY en .env o en Plane → Perfil → API Tokens."
            )
    except Exception as e:
        logger.warning(f"⚠️ [PLANE] Validación de conexión falló al arrancar: {e}")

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
