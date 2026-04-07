from sqlalchemy.orm import Session
from datetime import datetime
from app.services.plane_client import plane_client
from app.repositories.plane import ProjectIssueRepository, ProjectStateRepository, ProjectModuleRepository

import logging
logger = logging.getLogger(__name__)

class SyncService:
    def __init__(self, db: Session):
        self.db = db
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)

    async def sync_project_data(self, sync_modules=True, sync_states=True, sync_issues=True, associate_modules=True, cleanup_orphans=True):
        """
        Sincronización Maestra con Mapeo de Módulos Real-Time.
        Refactorizada: cada paso es un método privado, configurable y atómico.
        """
        sync_start_time = datetime.utcnow()
        logger.info("🚀 [SYNC] Iniciando sincronización de módulos y tareas...")
        
        modules_synced = 0
        issues_synced = 0
        issues_with_modules = 0
        plane_issues = None
        
        if sync_modules:
            modules_synced = await self._sync_modules()
        if sync_states:
            await self._sync_states()
        if sync_issues:
            plane_issues, issues_synced = await self._sync_issues()
        if associate_modules:
            if plane_issues is None:
                plane_issues = await plane_client.fetch_issues(force_fresh=True)
            issues_with_modules = await self._associate_modules_to_issues(plane_issues)
        if cleanup_orphans:
            await self._cleanup_orphans(sync_start_time)
        
        sync_result = {
            "status": "success",
            "modules_synced": modules_synced,
            "issues_synced": issues_synced,
            "issues_with_modules": issues_with_modules,
            "timestamp": datetime.utcnow().isoformat()
        }
        logger.info(f"✅ [SYNC] Sincronización completada: {sync_result}")
        return sync_result

    async def _sync_modules(self):
        modules_synced = 0
        logger.info("📚 [SYNC] Paso 1: Sincronizando módulos...")
        try:
            plane_modules = await plane_client.fetch_modules()
            logger.debug(f"📚 [MODULES] Raw data: {len(plane_modules)} módulos encontrados")
            for pm in plane_modules:
                try:
                    self.module_repo.create_or_update({
                        'id': pm.id,
                        'name': pm.name,
                        'description': getattr(pm, 'description', ''),
                        'status': getattr(pm, 'status', None),
                        'updated_at': datetime.utcnow()
                    })
                    modules_synced += 1
                    logger.debug(f"✅ [MODULES] Sincronizado: {pm.id} -> {pm.name}")
                except Exception as e:
                    logger.error(f"❌ [MODULES] Error sincronizando módulo {pm.id}: {e}")
            logger.info(f"📚 [SYNC] Módulos sincronizados: {modules_synced}/{len(plane_modules)}")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 1 (módulos): {e}", exc_info=True)
        return modules_synced

    async def _sync_states(self):
        logger.info("🔄 [SYNC] Paso 2: Sincronizando estados...")
        try:
            plane_states = await plane_client.fetch_states()
            logger.debug(f"📊 [STATES] {len(plane_states)} estados encontrados")
            for ps in plane_states:
                self.state_repo.create_or_update({
                    'id': ps.id,
                    'name': ps.name,
                    'group': ps.group,
                    'color': ps.color
                })
            logger.info(f"✅ [SYNC] Estados sincronizados: {len(plane_states)}")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 2 (estados): {e}", exc_info=True)

    async def _sync_issues(self):
        issues_synced = 0
        logger.info("📝 [SYNC] Paso 3: Sincronizando tareas...")
        plane_issues = []
        try:
            plane_issues = await plane_client.fetch_issues(force_fresh=True)
            logger.debug(f"📋 [ISSUES] {len(plane_issues)} tareas encontradas")
            for pi in plane_issues:
                try:
                    proj_id = None
                    if pi.project_detail and isinstance(pi.project_detail, dict):
                        proj_id = pi.project_detail.get('identifier')
                        
                    issue_data = {
                        'id': pi.id,
                        'sequence_id': pi.sequence_id,
                        'project_identifier': proj_id,
                        'name': pi.name,
                        'priority': pi.priority,
                        'state_id': pi.state_id or pi.state,
                        'assignees': [a.model_dump() for a in pi.assignee_details],
                        'labels': [l.model_dump() for l in pi.label_details],
                        'cycle_id': getattr(pi, 'cycle_id', None),
                        'cycle_name': getattr(pi, 'cycle_name', None),
                        'created_at_plane': pi.created_at,
                        'updated_at_plane': pi.updated_at,
                        'completed_at_plane': pi.completed_at,
                        'last_sync': datetime.utcnow()
                    }
                    self.issue_repo.create_or_update(issue_data)
                    issues_synced += 1
                    logger.debug(f"✅ [ISSUES] Sincronizada: {pi.id} -> {pi.name}")
                except Exception as e:
                    logger.error(f"❌ [ISSUES] Error sincronizando issue {pi.id}: {e}")
            logger.info(f"📝 [SYNC] Issues sincronizadas: {issues_synced}/{len(plane_issues)}")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 3 (issues): {e}", exc_info=True)
        return plane_issues, issues_synced

    async def _associate_modules_to_issues(self, plane_issues):
        issues_with_modules = 0
        logger.info("🔗 [SYNC] Paso 4: Asociando módulos a tareas...")
        try:
            # 1. Limpiar asociaciones previas para evitar duplicados
            # Plane a veces no envía 'deleted' sino que simplemente deja de enviar el issue
            db_issues = self.issue_repo.get_all()
            for db_i in db_issues:
                db_i.modules_rel.clear()
            self.db.commit()

            # 2. Iterar por cada módulo y obtener sus issues
            db_modules = self.module_repo.get_all()
            for module in db_modules:
                endpoint = f"modules/{module.id}/module-issues"
                issues_in_module = await plane_client._fetch_all_pages(endpoint)
                
                for im in issues_in_module:
                    # Plane API devuelve dos estructuras en v1 para module-issues: 
                    # El root puede ser el issue mismo o un wrap { issue: 'id' }
                    issue_id = im.get('issue') if isinstance(im.get('issue'), str) else im.get('id')
                    if not issue_id:
                        continue

                    db_issue = self.issue_repo.get_by_id(issue_id)
                    if db_issue:
                        db_issue.modules_rel.append(module)
                        issues_with_modules += 1
                        logger.debug(f"🔗 [LINK] Issue {issue_id} <- Módulo {module.id}")
            
            self.db.commit()
            logger.info(f"🔗 [SYNC] Total de enlaces creados (Issues en Módulos): {issues_with_modules}")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 4 (asociaciones): {e}", exc_info=True)
            self.db.rollback()
        return issues_with_modules

    async def _cleanup_orphans(self, sync_start_time):
        logger.info("🧹 [SYNC] Paso 5: Limpieza de datos huérfanos...")
        try:
            from app.models.plane import ProjectIssue
            deleted = self.db.query(ProjectIssue).filter(
                ProjectIssue.last_sync < sync_start_time
            ).delete()
            self.db.commit()
            if deleted > 0:
                logger.info(f"🧹 [SYNC] Limpiadas {deleted} tareas huérfanas")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 5 (limpieza): {e}")


