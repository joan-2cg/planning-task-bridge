from sqlalchemy import Column, Integer, String, Boolean, Enum
from app.db.session import Base
import enum

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    LIDER = "lider"
    VIEWER = "viewer"

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=True)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.VIEWER)
    is_active = Column(Boolean, default=True)
