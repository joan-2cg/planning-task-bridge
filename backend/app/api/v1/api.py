from fastapi import APIRouter
from app.api.v1.endpoints import auth, plane, diagnose

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(plane.router, prefix="/plane", tags=["plane"])
api_router.include_router(diagnose.router, prefix="/plane", tags=["diagnostics"])
