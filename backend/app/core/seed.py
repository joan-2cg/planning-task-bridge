from sqlalchemy.orm import Session
from app.db.session import SessionLocal, engine, Base
from app.models.user import User, UserRole
from app.models.plane import ProjectIssue, ProjectState # Importamos modelos para que se creen las tablas
from app.core.security import get_password_hash
import sys

def seed_db():
    print("Iniciando creación de tablas...")
    # 1. Recrear tablas
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        print("Insertando usuarios iniciales...")
        users = [
            {
                "email": "admin@medellin.gov.co",
                "full_name": "Admin General",
                "password": "admin123",
                "role": UserRole.ADMIN
            },
            {
                "email": "lider@medellin.gov.co",
                "full_name": "Líder de Proyecto",
                "password": "lider123",
                "role": UserRole.LIDER
            }
        ]

        for user_data in users:
            # Hash password usando la función centralizada de security.py
            hashed = get_password_hash(user_data["password"])
            db_user = User(
                email=user_data["email"],
                full_name=user_data["full_name"],
                hashed_password=hashed,
                role=user_data["role"],
                is_active=True
            )
            db.add(db_user)
        
        db.commit()
        print("Base de datos poblada exitosamente en PostgreSQL.")
    except Exception as e:
        print(f"ERROR: No se pudo poblar la BD: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_db()
