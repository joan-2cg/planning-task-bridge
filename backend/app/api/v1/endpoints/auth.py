from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import logging

from app.db.session import get_db
from app.models.user import User
from app.schemas.user import LoginRequest, Token, UserPublic
from app.core.security import verify_password, create_access_token
from app.api.deps import get_current_user

# Configurar logging para diagnóstico
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()

@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, db: Session = Depends(get_db)):
    """
    Endpoint de login con diagnóstico detallado en consola.
    """
    logger.info(f"Intento de login para: {login_data.email}")
    
    # 1. Buscar usuario
    user = db.query(User).filter(User.email == login_data.email).first()
    if not user:
        logger.warning(f"Login fallido: Usuario {login_data.email} no encontrado en la base de datos.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas (U)",
        )
    
    # 2. Verificar contraseña
    if not verify_password(login_data.password, user.hashed_password):
        logger.warning(f"Login fallido: Contraseña incorrecta para {login_data.email}. (Longitud recibida: {len(login_data.password)})")
        # Para diagnóstico temporal, mostramos si el hash empieza por $2b$ (Bcrypt)
        logger.info(f"Formato de hash en DB: {user.hashed_password[:10]}...")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas (P)",
        )
    
    if not user.is_active:
        logger.warning(f"Login fallido: Usuario {login_data.email} está inactivo.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario inactivo",
        )

    # 3. Generar Token
    logger.info(f"Login exitoso: {login_data.email} (Rol: {user.role})")
    access_token = create_access_token(
        data={"user_id": user.id, "email": user.email, "role": str(user.role)}
    )
    
    return {"access_token": access_token, "token_type": "bearer"}

@router.get("/me", response_model=UserPublic)
def read_user_me(current_user: User = Depends(get_current_user)):
    return current_user
