from fastapi import APIRouter, Depends, HTTPException, status
from google.cloud.firestore import Client
import logging

from app.db.session import get_db
from app.models.user import User
from app.repositories.plane import UserRepository
from app.schemas.user import LoginRequest, Token, UserPublic
from app.core.security import verify_password, create_access_token
from app.api.deps import get_current_user

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, db: Client = Depends(get_db)):
    logger.info(f"Intento de login para: {login_data.email}")

    user = UserRepository(db).get_by_email(login_data.email)
    if not user:
        logger.warning(f"Login fallido: Usuario {login_data.email} no encontrado.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas (U)",
        )

    if not verify_password(login_data.password, user.hashed_password):
        logger.warning(f"Login fallido: Contraseña incorrecta para {login_data.email}.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales incorrectas (P)",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario inactivo",
        )

    logger.info(f"Login exitoso: {login_data.email} (Rol: {user.role})")
    access_token = create_access_token(
        data={"user_id": user.id, "email": user.email, "role": str(user.role)}
    )
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me", response_model=UserPublic)
def read_user_me(current_user: User = Depends(get_current_user)):
    return current_user
