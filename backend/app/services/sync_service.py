import logging
import asyncio
from datetime import datetime
from google.cloud.firestore import Client

from app.services.plane_client import plane_client
from app.repositories.plane import (
    ProjectIssueRepository,
    ProjectStateRepository,
    ProjectModuleRepository,
    SystemConfigRepository,
)

logger = logging.getLogger(__name__)


class SyncService:
    def __init__(self, db: Client):
        self.db = db
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)

    async def sync_project_data(
        self,
        sync_modules=True,
        sync_states=True,
        sync_issues=True,
        associate_modules=True,
        cleanup_orphans=True,
    ):
        sync_start_time = datetime.utcnow()
        logger.info("🚀 [SYNC] Iniciando sincronización completa con Firestore...")

        # Limpiar caché del cliente Plane
        try:
            plane_client.clear_cache()
        except Exception as e:
            logger.warning(f"⚠️ [SYNC] No se pudo limpiar caché: {e}")

        modules_synced = 0
        issues_synced = 0
        issues_with_modules = 0
        plane_issues = None

        logger.info("⏳ [SYNC] Descargando datos de Plane en paralelo...")
        tasks = [
            plane_client.fetch_modules(),
            plane_client.fetch_states(),
            plane_client.fetch_labels(),
            plane_client.fetch_issues(force_fresh=True) if sync_issues else asyncio.sleep(0, result=[]),
        ]
        raw_modules, raw_states, raw_labels, plane_issues = await asyncio.gather(*tasks)

        if sync_modules:
            modules_synced = self._process_modules(raw_modules, sync_start_time)

        if sync_states:
            self._process_states(raw_states)

        label_catalog = {l["id"]: {"name": l["name"], "color": l["color"]} for l in raw_labels}

        if sync_issues:
            _, issues_synced = await self._process_issues(plane_issues, label_catalog, sync_start_time)

        if associate_modules:
            issues_with_modules = await self._associate_modules_parallel(raw_modules)

        if cleanup_orphans:
            self._cleanup_orphan_issues(sync_start_time)
            self._purge_stale_modules(sync_start_time)

        sync_result = {
            "status": "success",
            "modules_synced": modules_synced,
            "issues_synced": issues_synced,
            "issues_with_modules": issues_with_modules,
            "timestamp": sync_start_time.isoformat(),
        }

        SystemConfigRepository(self.db).set_config(
            "LAST_SYNC_TIME",
            sync_result["timestamp"],
            "Marca de tiempo de la última sincronización exitosa",
        )

        # Generar snapshot de logros tras cada sync exitoso
        try:
            from app.services.achievements_service import AchievementsService
            await AchievementsService(self.db).generate_snapshot()
        except Exception as e:
            logger.warning(f"⚠️ [SYNC] No se pudo generar snapshot de logros: {e}")

        logger.info(f"✅ [SYNC] Completada: {sync_result}")
        return sync_result

    # ── Módulos ────────────────────────────────────────────────────────────
    def _process_modules(self, plane_modules, sync_start_time: datetime) -> int:
        count = 0
        for pm in plane_modules:
            try:
                self.module_repo.create_or_update({
                    "id": pm.id,
                    "name": pm.name,
                    "description": getattr(pm, "description", ""),
                    "status": getattr(pm, "status", None),
                    "sync_date": sync_start_time,
                })
                count += 1
            except Exception as e:
                logger.error(f"❌ [MODULES] Error módulo {pm.id}: {e}")
        return count

    # ── Estados ────────────────────────────────────────────────────────────
    def _process_states(self, plane_states):
        for ps in plane_states:
            self.state_repo.create_or_update({
                "id": ps.id,
                "name": ps.name,
                "group": ps.group,
                "color": ps.color,
            })

    # ── Issues ─────────────────────────────────────────────────────────────
    async def _process_issues(self, plane_issues, label_catalog: dict, sync_start_time: datetime):
        issues_synced = 0
        for pi in plane_issues:
            try:
                proj_id = pi.project_detail.get("identifier") if pi.project_detail else None
                resolved_labels = [
                    label_catalog[lid]
                    for lid in (getattr(pi, "labels", []) or [])
                    if lid in label_catalog
                ]
                self.issue_repo.create_or_update({
                    "id": pi.id,
                    "sequence_id": pi.sequence_id,
                    "project_identifier": proj_id,
                    "name": pi.name,
                    "priority": pi.priority,
                    "state_id": pi.state_id or pi.state,
                    "assignees": [a.model_dump() for a in pi.assignee_details],
                    "labels": resolved_labels,
                    "cycle_id": getattr(pi, "cycle_id", None),
                    "cycle_name": getattr(pi, "cycle_name", None),
                    "created_at_plane": pi.created_at,
                    "updated_at_plane": pi.updated_at,
                    "completed_at_plane": pi.completed_at,
                    "last_sync": sync_start_time,
                })
                issues_synced += 1
            except Exception as e:
                logger.error(f"❌ [ISSUES] Error issue {pi.id}: {e}")
        return plane_issues, issues_synced

    # ── Asociaciones módulo↔issue ──────────────────────────────────────────
    async def _associate_modules_parallel(self, plane_modules) -> int:
        logger.info(f"🔗 [SYNC] Asociando {len(plane_modules)} módulos en paralelo...")

        async def sync_single_module(pm):
            try:
                endpoint = f"modules/{pm.id}/module-issues"
                issues_in_module = await plane_client._fetch_all_pages(endpoint)

                plane_issue_ids: set[str] = set()
                for im in issues_in_module:
                    issue_id = im.get("issue") if isinstance(im.get("issue"), str) else im.get("id")
                    if issue_id:
                        plane_issue_ids.add(issue_id)

                for issue_id in plane_issue_ids:
                    issue = self.issue_repo.get_by_id(issue_id)
                    if issue:
                        current_ids = set(issue.module_ids)
                        if pm.id not in current_ids:
                            current_ids.add(pm.id)
                            self.issue_repo.set_module_ids(issue_id, list(current_ids))

                return len(plane_issue_ids)
            except Exception as e:
                logger.error(f"❌ [ASSOCIATE] Error módulo {pm.id}: {e}")
                return 0

        results = await asyncio.gather(*[sync_single_module(pm) for pm in plane_modules])
        return sum(results)

    # ── Limpieza ───────────────────────────────────────────────────────────
    def _cleanup_orphan_issues(self, sync_start_time: datetime):
        logger.info("🧹 [SYNC] Limpiando issues huérfanas...")
        try:
            self.issue_repo.delete_before(sync_start_time)
        except Exception as e:
            logger.error(f"❌ [SYNC] Error limpiando issues: {e}")

    def _purge_stale_modules(self, sync_start_time: datetime):
        logger.info("🧹 [SYNC] Purgando módulos obsoletos...")
        try:
            self.module_repo.delete_before(sync_start_time)
        except Exception as e:
            logger.error(f"❌ [SYNC] Error purgando módulos: {e}")
