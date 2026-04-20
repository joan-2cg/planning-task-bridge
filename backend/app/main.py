from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging
from app.core.config import settings
from app.api.v1.api import api_router
from app.db.session import engine, Base, SessionLocal
from app.repositories.plane import SystemConfigRepository
# Importar modelos para que SQLAlchemy los detecte al crear tablas
from app.models.user import User, UserRole
from app.models.plane import ProjectIssue, ProjectState, ProjectModule, ProjectCycle, ProjectWorkspace, Project, SystemConfig
from app.core.security import get_password_hash

# Configuración de logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Creación automática de tablas (Auto-Migration)
Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Iniciando Plane Real-time Monitor...")
    
    # 🏁 Semilla inicial: Si la BD está vacía, copiar valores del .env
    db = SessionLocal()
    try:
        repo = SystemConfigRepository(db)
        if not repo.get_all():
            logger.info("🌱 Sembrando configuración inicial desde .env...")
            if settings.PLANE_BASE_URL:
                repo.set_config("PLANE_BASE_URL", settings.PLANE_BASE_URL, "URL base de Plane (desde .env)")
            if settings.PLANE_API_KEY:
                repo.set_config("PLANE_API_KEY", settings.PLANE_API_KEY, "API Key (desde .env)")
            if settings.PLANE_WORKSPACE_SLUG:
                repo.set_config("PLANE_WORKSPACE_SLUG", settings.PLANE_WORKSPACE_SLUG, "Workspace Slug (desde .env)")
            if settings.PLANE_PROJECT_ID:
                repo.set_config("PLANE_PROJECT_ID", settings.PLANE_PROJECT_ID, "Project ID (desde .env)")
            logger.info("✅ Configuración sembrada con éxito.")
            
        # 👤 Semilla de Usuario: Asegurar que el administrador del .env exista y tenga la contraseña correcta
        admin_email = settings.FIRST_SUPERUSER.strip()
        admin_password = settings.FIRST_SUPERUSER_PASSWORD.strip()
        
        admin_user = db.query(User).filter(User.email == admin_email).first()
        
        if not admin_user:
            logger.info(f"🌱 Creando usuario administrador inicial: {admin_email}...")
            admin_user = User(
                email=admin_email,
                hashed_password=get_password_hash(admin_password),
                full_name="Administrador del Sistema",
                role=UserRole.ADMIN,
                is_active=True
            )
            db.add(admin_user)
            db.commit()
            logger.info("✅ Usuario administrador creado con éxito.")
        else:
            # 🔄 Forzar actualización de contraseña para asegurar sincronización con .env
            logger.info(f"🔄 Sincronizando contraseña para {admin_email}...")
            admin_user.hashed_password = get_password_hash(admin_password)
            db.add(admin_user)
            db.commit()
            logger.info("✅ Contraseña de administrador sincronizada con .env.")
    except Exception as e:
        logger.error(f"❌ Error sembrando configuración: {e}")
    finally:
        db.close()
        
    yield

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    lifespan=lifespan
)

# CORS Config
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ruteo API V1
app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get("/")
def read_root():
    return {"status": "online", "project": settings.PROJECT_NAME}
