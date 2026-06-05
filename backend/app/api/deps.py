from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from google.cloud.firestore import Client

from app.db.session import get_db
from app.core.config import settings
from app.core.security import ALGORITHM
from app.models.user import User
from app.schemas.user import TokenData
from app.repositories.plane import UserRepository

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Client = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No se pudieron validar las credenciales",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("user_id")
        if user_id is None:
            raise credentials_exception
        token_data = TokenData(
            user_id=user_id,
            email=payload.get("email"),
            role=payload.get("role"),
        )
    except JWTError:
        raise credentials_exception

    user = UserRepository(db).get_by_id(str(token_data.user_id))
    if user is None:
        raise credentials_exception
    return user


def get_plane_service(db: Client = Depends(get_db)):
    from app.services.plane_service import PlaneService
    return PlaneService(db)


def get_sync_service(db: Client = Depends(get_db)):
    from app.services.sync_service import SyncService
    return SyncService(db)
