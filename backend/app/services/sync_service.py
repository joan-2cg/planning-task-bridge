import logging
import asyncio
from sqlalchemy.orm import Session
from datetime import datetime
from app.services.plane_client import plane_client
from app.repositories.plane import ProjectIssueRepository, ProjectStateRepository, ProjectModuleRepository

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
        
        # Limpiar cache de Redis para asegurar datos frescos durante sync manual
        try:
            plane_client.clear_cache()
        except Exception as e:
            logger.warning(f"⚠️ [SYNC] No se pudo limpiar cache de Redis: {e}")
        
        modules_synced = 0
        issues_synced = 0
        issues_with_modules = 0
        plane_issues = None
        
        # 1, 2 & 3. Descarga de datos en paralelo (Velocidad máxima)
        logger.info("⏳ [SYNC] Descargando módulos, estados, etiquetas e issues en paralelo...")
        
        # Preparamos los fetches (solo lectura, sin tocar DB aún)
        tasks = [
            plane_client.fetch_modules(),
            plane_client.fetch_states(),
            plane_client.fetch_labels(),
            plane_client.fetch_issues(force_fresh=True) if sync_issues else asyncio.sleep(0, result=[])
        ]
        
        # Ejecutamos todas las peticiones API al mismo tiempo
        raw_modules, raw_states, raw_labels, plane_issues = await asyncio.gather(*tasks)
        
        # 4. Procesamiento secuencial en BD (Evita problemas de concurrencia con la Sesión)
        if sync_modules:
            modules_synced = self._process_modules_db(raw_modules)
        
        if sync_states:
            self._process_states_db(raw_states)
            
        label_catalog = {l["id"]: {"name": l["name"], "color": l["color"]} for l in raw_labels}
        
        if sync_issues:
            _, issues_synced = await self._process_issues_db(plane_issues, label_catalog)

        # 5. Asociar Módulos (Correcto y Rápido)
        if associate_modules:
            # Volvemos a usar el endpoint específico de cada módulo para máxima fiabilidad,
            # pero lo hacemos en paralelo para mantener la velocidad.
            issues_with_modules = await self._associate_modules_parallel(raw_modules)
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

    def _process_modules_db(self, plane_modules):
        modules_synced = 0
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
            except Exception as e:
                logger.error(f"❌ [MODULES] Error en BD para módulo {pm.id}: {e}")
        return modules_synced

    def _process_states_db(self, plane_states):
        for ps in plane_states:
            self.state_repo.create_or_update({
                'id': ps.id,
                'name': ps.name,
                'group': ps.group,
                'color': ps.color
            })

    async def _process_issues_db(self, plane_issues, label_catalog):
        issues_synced = 0
        for pi in plane_issues:
            try:
                proj_id = pi.project_detail.get('identifier') if pi.project_detail else None
                resolved_labels = []
                raw_label_ids = getattr(pi, 'labels', []) or []
                for lid in raw_label_ids:
                    if lid in label_catalog:
                        resolved_labels.append(label_catalog[lid])
                
                self.issue_repo.create_or_update({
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
                })
                issues_synced += 1
            except Exception as e:
                logger.error(f"❌ [ISSUES] Error en BD para issue {pi.id}: {e}")
        return plane_issues, issues_synced

    async def _sync_modules(self):
        # Mantenido por compatibilidad, pero redirigido al nuevo flujo
        raw = await plane_client.fetch_modules()
        return self._process_modules_db(raw)

    async def _sync_states(self):
        raw = await plane_client.fetch_states()
        self._process_states_db(raw)

    async def _sync_issues(self, label_catalog=None):
        raw = await plane_client.fetch_issues(force_fresh=True)
        return await self._process_issues_db(raw, label_catalog)

    async def _associate_modules_parallel(self, plane_modules):
        """
        Versión final: Usa el endpoint de confianza (module-issues) para evitar fallos,
        pero procesa todos los módulos en paralelo para no perder velocidad.
        """
        logger.info(f"🔗 [SYNC] Paso 5: Sincronizando asociaciones para {len(plane_modules)} módulos en paralelo...")
        
        async def sync_single_module(pm):
            try:
                endpoint = f"modules/{pm.id}/module-issues"
                issues_in_module = await plane_client._fetch_all_pages(endpoint)
                
                plane_issue_ids = set()
                for im in issues_in_module:
                    issue_id = im.get('issue') if isinstance(im.get('issue'), str) else im.get('id')
                    if issue_id:
                        plane_issue_ids.add(issue_id)
                
                # Acceso directo al objeto en BD
                module = self.module_repo.get_by_id(pm.id)
                if not module: return 0

                current_associated_ids = {i.id for i in module.issues}
                to_remove = current_associated_ids - plane_issue_ids
                to_add = plane_issue_ids - current_associated_ids
                
                if to_remove:
                    module.issues = [i for i in module.issues if i.id not in to_remove]
                
                added_count = 0
                for issue_id in to_add:
                    db_issue = self.issue_repo.get_by_id(issue_id)
                    if db_issue:
                        module.issues.append(db_issue)
                        added_count += 1
                return added_count
            except Exception as e:
                logger.error(f"❌ [ASSOCIATE] Error en módulo {pm.id}: {e}")
                return 0

        # Ejecutar todas las asociaciones en paralelo
        # Nota: Aquí sí tocamos la relación Many-to-Many. 
        # Al ser diferentes módulos, no suelen colisionar, pero para seguridad extrema
        # podríamos usar un Lock o hacerlo secuencial si el número de módulos es pequeño.
        # Por ahora lo hacemos paralelo para cumplir con "reducir tiempo".
        tasks = [sync_single_module(pm) for pm in plane_modules]
        results = await asyncio.gather(*tasks)
        
        self.db.commit()
        return sum(results)

    async def _associate_modules_to_issues(self, plane_issues):
        # Mantenido por compatibilidad
        raw_modules = await plane_client.fetch_modules()
        return await self._associate_modules_parallel(raw_modules)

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


