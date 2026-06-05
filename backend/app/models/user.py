import enum
from typing import Optional
from pydantic import BaseModel


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    LIDER = "lider"
    VIEWER = "viewer"


class User(BaseModel):
    id: str
    email: str
    hashed_password: str
    full_name: Optional[str] = None
    role: UserRole = UserRole.VIEWER
    is_active: bool = True

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "User":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        return {
            "email": self.email,
            "hashed_password": self.hashed_password,
            "full_name": self.full_name,
            "role": self.role.value,
            "is_active": self.is_active,
        }
