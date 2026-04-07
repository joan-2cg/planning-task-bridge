"""
Servicio de Sincronización con Retry Logic y Reintentos Exponenciales
Ubicación: backend/app/services/sync_service_enhanced.py
"""

import asyncio
import logging
from datetime import datetime
from typing import Dict, Tuple
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

class SyncServiceEnhanced:
    """Versión mejorada del SyncService con retry logic"""
    
    def __init__(self, db: Session, max_retries: int = 3, base_delay: float = 2.0):
        """
        Args:
            db: Sesión de BD
            max_retries: Máximo número de intentos
            base_delay: Delay inicial en segundos (se duplica cada intento)
        """
        from app.repositories.plane import (
            ProjectIssueRepository, 
            ProjectStateRepository, 
            ProjectModuleRepository
        )
        from app.services.sync_service import SyncService
        
        self.db = db
        self.max_retries = max_retries
        self.base_delay = base_delay
        self.sync_service = SyncService(db)
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)
    
    async def sync_with_retry(self) -> Tuple[bool, Dict]:
        """
        Ejecuta sincronización con reintentos exponenciales
        
        Returns:
            (success: bool, result: dict)
        """
        logger.info("🚀 Iniciando sincronización con retry logic...")
        
        stats = {
            "attempts": 0,
            "total_retries": self.max_retries,
            "success": False,
            "last_error": None,
            "modules_synced": 0,
            "issues_synced": 0,
            "states_synced": 0,
            "duration_seconds": 0
        }
        
        start_time = datetime.utcnow()
        
        for attempt in range(self.max_retries):
            stats["attempts"] = attempt + 1
            
            try:
                logger.info(f"[Intento {attempt + 1}/{self.max_retries}] Sincronizando...")
                
                # Ejecutar sync
                await self.sync_service.sync_project_data()
                
                # Obtener stats
                modules = self.module_repo.get_all()
                issues = self.issue_repo.get_all()
                states = self.state_repo.get_all()
                
                stats["modules_synced"] = len(modules) if modules else 0
                stats["issues_synced"] = len(issues) if issues else 0
                stats["states_synced"] = len(states) if states else 0
                stats["success"] = True
                
                logger.info(f"✅ Sincronización exitosa en intento {attempt + 1}")
                logger.info(f"   📚 Módulos: {stats['modules_synced']}")
                logger.info(f"   📋 Tareas: {stats['issues_synced']}")
                logger.info(f"   🔄 Estados: {stats['states_synced']}")
                
                return True, stats
                
            except Exception as e:
                error_msg = str(e)
                stats["last_error"] = error_msg
                
                # Si es último intento, fallar
                if attempt == self.max_retries - 1:
                    logger.error(f"❌ Sincronización falló después de {self.max_retries} intentos")
                    logger.error(f"   Error final: {error_msg}")
                    return False, stats
                
                # Calcular delay (backoff exponencial)
                wait_time = self.base_delay * (2 ** attempt)
                logger.warning(f"⚠️ Intento {attempt + 1} falló: {error_msg}")
                logger.warning(f"   Esperando {wait_time}s antes de reintentar...")
                
                await asyncio.sleep(wait_time)
        
        # Estadísticas finales
        duration = (datetime.utcnow() - start_time).total_seconds()
        stats["duration_seconds"] = duration
        
        return False, stats
    
    async def sync_with_fallback(self) -> Dict:
        """
        Intenta sincronización con fallback a BD local
        Si Plane API falla, usa datos existentes en BD
        """
        logger.info("🚀 Sincronización con fallback...")
        
        # Intentar sync
        success, stats = await self.sync_with_retry()
        
        if success:
            logger.info("✅ Sincronización exitosa")
            return {
                "status": "success",
                "source": "plane_api",
                **stats
            }
        else:
            # Fallback: usar datos de BD
            logger.warning("⚠️ Plane API no disponible, usando datos de BD local...")
            
            modules = self.module_repo.get_all()
            issues = self.issue_repo.get_all()
            
            logger.info(f"📦 Datos locales disponibles:")
            logger.info(f"   📚 Módulos en BD: {len(modules) if modules else 0}")
            logger.info(f"   📋 Tareas en BD: {len(issues) if issues else 0}")
            
            return {
                "status": "fallback",
                "source": "local_database",
                "warning": "Plane API no disponible",
                **stats
            }

async def run_sync_with_retry(db: Session):
    """Helper para ejecutar en background"""
    sync_enhanced = SyncServiceEnhanced(db)
    return await sync_enhanced.sync_with_retry()

async def run_sync_with_fallback(db: Session):
    """Helper con fallback"""
    sync_enhanced = SyncServiceEnhanced(db)
    return await sync_enhanced.sync_with_fallback()
