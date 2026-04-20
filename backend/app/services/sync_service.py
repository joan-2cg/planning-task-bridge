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
        # Cargar catálogo de labels para resolución de IDs durante sync de issues
        label_catalog = {}
        try:
            raw_labels = await plane_client.fetch_labels()
            label_catalog = {l["id"]: {"name": l["name"], "color": l["color"]} for l in raw_labels}
            logger.info(f"🏷️ [SYNC] Catálogo de labels cargado: {len(label_catalog)} etiquetas")
        except Exception as e:
            logger.warning(f"⚠️ [SYNC] No se pudo cargar catálogo de labels: {e}")
        if sync_issues:
            plane_issues, issues_synced = await self._sync_issues(label_catalog)
        if associate_modules:
            if plane_issues is None:
                plane_issues = await plane_client.fetch_issues(force_fresh=True)
            issues_with_modules = await self._associate_modules_to_issues(plane_issues)
        if cleanup_orphans:
            await self._cleanup_orphans(sync_start_time)
            await self._purge_stale_modules(sync_start_time)
        
        sync_result = {
            "status": "success",
            "modules_synced": modules_synced,
            "issues_synced": issues_synced,
            "issues_with_modules": issues_with_modules,
            "timestamp": sync_start_time.isoformat()
        }
        
        # Guardar en SystemConfig para persistencia global
        from app.repositories.plane import SystemConfigRepository
        config_repo = SystemConfigRepository(self.db)
        config_repo.set_config("LAST_SYNC_TIME", sync_result["timestamp"], "Marca de tiempo de la última sincronización exitosa")
        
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
                        'sync_date': datetime.utcnow()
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

    async def _sync_issues(self, label_catalog=None):
        issues_synced = 0
        logger.info("📝 [SYNC] Paso 3: Sincronizando tareas...")
        plane_issues = []
        if label_catalog is None:
            label_catalog = {}
        try:
            plane_issues = await plane_client.fetch_issues(force_fresh=True)
            logger.debug(f"📋 [ISSUES] {len(plane_issues)} tareas encontradas")
            for pi in plane_issues:
                try:
                    proj_id = None
                    if pi.project_detail and isinstance(pi.project_detail, dict):
                        proj_id = pi.project_detail.get('identifier')
                    
                    # RESOLUCIÓN PROFUNDA DE ETIQUETAS: de IDs a objetos [{name, color}]
                    resolved_labels = []
                    
                    # Opción A: Detalles ya presentes (poco común pero posible)
                    if hasattr(pi, 'label_details') and pi.label_details:
                        resolved_labels = [l.model_dump() for l in pi.label_details]
                    
                    # Opción B: Mapeo de IDs (labels field) contra el catálogo global
                    # Esto es lo más común en Plane API
                    if not resolved_labels:
                        raw_label_ids = getattr(pi, 'labels', []) or []
                        if isinstance(raw_label_ids, list):
                            for lid in raw_label_ids:
                                if lid in label_catalog:
                                    resolved_labels.append(label_catalog[lid])
                                    logger.debug(f"🏷️ Label resuelta: {lid} -> {label_catalog[lid]['name']}")
                    
                    issue_data = {
                        'id': pi.id,
                        'sequence_id': pi.sequence_id,
                        'project_identifier': proj_id,
                        'name': pi.name,
                        'priority': pi.priority,
                        'state_id': pi.state_id or pi.state,
                        'assignees': [a.model_dump() for a in pi.assignee_details],
                        'labels': resolved_labels,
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
        logger.info("🔗 [SYNC] Paso 4: Sincronizando asociaciones Módulo-Tarea...")
        try:
            db_modules = self.module_repo.get_all()
            
            for module in db_modules:
                logger.debug(f"🔍 Procesando asociaciones para módulo: {module.name}")
                endpoint = f"modules/{module.id}/module-issues"
                issues_in_module = await plane_client._fetch_all_pages(endpoint)
                
                # Obtener IDs de las tareas que pertenecen al módulo según Plane
                plane_issue_ids = set()
                for im in issues_in_module:
                    issue_id = im.get('issue') if isinstance(im.get('issue'), str) else im.get('id')
                    if issue_id:
                        plane_issue_ids.add(issue_id)

                # 1. Eliminar asociaciones que ya no existen para ESTE módulo
                # Filtramos las relaciones actuales del módulo en BD
                current_associated_ids = {i.id for i in module.issues}
                to_remove = current_associated_ids - plane_issue_ids
                
                if to_remove:
                    logger.debug(f"🧹 Eliminando {len(to_remove)} asociaciones obsoletas para módulo {module.name}")
                    module.issues = [i for i in module.issues if i.id not in to_remove]

                # 2. Agregar nuevas asociaciones
                to_add_ids = plane_issue_ids - current_associated_ids
                for issue_id in to_add_ids:
                    db_issue = self.issue_repo.get_by_id(issue_id)
                    if db_issue:
                        module.issues.append(db_issue)
                        issues_with_modules += 1
                        logger.debug(f"🔗 Nueva asociación: {issue_id} -> {module.name}")

            self.db.commit()
            logger.info(f"✅ [SYNC] Asociaciones actualizadas exitosamente.")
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

    async def _purge_stale_modules(self, sync_start_time):
        logger.info("🧹 [SYNC] Paso 6: Purgando módulos obsoletos...")
        try:
            from app.models.plane import ProjectModule
            deleted = self.db.query(ProjectModule).filter(
                ProjectModule.sync_date < sync_start_time
            ).delete()
            self.db.commit()
            if deleted > 0:
                logger.info(f"🧹 [SYNC] Eliminados {deleted} módulos obsoletos de la BD")
        except Exception as e:
            logger.error(f"❌ [SYNC] Error en PASO 6 (purga de módulos): {e}")


