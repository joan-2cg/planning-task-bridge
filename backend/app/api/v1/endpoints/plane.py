from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from google.cloud.firestore import Client
from app.services.plane_service import PlaneService
from app.services.sync_service import SyncService
from app.repositories.plane import ProjectModuleRepository, ProjectStateRepository, ProjectIssueRepository, SystemConfigRepository
from app.schemas.plane import PlaneConfigUpdate, SystemConfigSchema
from app.api.deps import get_current_user, get_db, get_plane_service, get_sync_service
from app.models.user import User
from datetime import datetime, timezone
from typing import Optional
import logging

router = APIRouter()
logger = logging.getLogger(__name__)

# ── Caché en memoria para check-updates (evita hammering a Plane API cada 8s) ──
import time as _time
_check_updates_cache: dict = {"latest": None, "ts": 0.0}
_CHECK_UPDATES_TTL = 45  # segundos

def _serialize_labels(labels_data):
    """
    Normaliza las etiquetas para que siempre sean una lista de objetos {name, color}.
    Diseñada para ser infalible ante SQLAlchemy JSON columns y strings.
    """
    if labels_data is None:
        return []
    
    # Si ya es una lista (SQLAlchemy JSON column suele devolver lista directamente)
    if isinstance(labels_data, list):
        items = labels_data
    elif isinstance(labels_data, str):
        import json
        try:
            items = json.loads(labels_data)
        except:
            return []
    else:
        return []

    if not isinstance(items, list):
        return []

    serialized = []
    for label in items:
        if isinstance(label, dict):
            serialized.append({
                "name": label.get("name") or label.get("label", "Unknown"),
                "color": label.get("color") or "#94a3b8"
            })
        elif isinstance(label, str):
            serialized.append({
                "name": label,
                "color": "#94a3b8"
            })
    return serialized

async def run_sync_in_background():
    """Ejecuta sincronización en segundo plano usando el cliente Firestore singleton."""
    from app.db.firestore import get_firestore
    from app.services.sync_service import SyncService
    db = get_firestore()
    sync_service = SyncService(db)
    await sync_service.sync_project_data()

@router.get("/stats")
async def get_stats(
    current_user: User = Depends(get_current_user),
    plane_service: PlaneService = Depends(get_plane_service),
    sync_service: SyncService = Depends(get_sync_service),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    try:
        stats = await plane_service.get_project_analytics()
        
        if stats.totalIssues == 0:
            logger.info("🗄️ DB vacía. Programando sincronización en segundo plano")
            background_tasks.add_task(sync_service.sync_project_data)
            return {"status": "success", "data": stats, "message": "DB vacía. Sincronización en background iniciada."}
        
        return {"status": "success", "data": stats}
    except Exception as e:
        logger.error(f"Error en GET /stats: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/issues/recent")
async def get_recent_issues(
    limit: int = 15,
    current_user: User = Depends(get_current_user),
    plane_service: PlaneService = Depends(get_plane_service)
):
    try:
        issues = await plane_service.get_recent_issues(limit)
        return {"status": "success", "data": issues}
    except Exception as e:
        logger.error(f"Error en GET /issues/recent: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/kanban/{module_name}")
async def get_kanban_board(
    module_name: str,
    current_user: User = Depends(get_current_user),
    plane_service: PlaneService = Depends(get_plane_service)
):
    try:
        board = await plane_service.get_issues_by_module(module_name)
        return {"status": "success", "data": board}
    except Exception as e:
        logger.error(f"Error en GET /kanban/{module_name}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/modules")
async def list_modules(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
    sync_service: SyncService = Depends(get_sync_service)
):
    """Retorna todos los módulos con estadísticas"""
    try:
        from app.repositories.plane import ProjectModuleRepository, ProjectStateRepository
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        modules = module_repo.get_all()
        if not modules:
            logger.warning("⚠️ [MODULES] Base de datos vacía. Sincronizando...")
            await sync_service.sync_project_data()
            modules = module_repo.get_all()
        
        if not modules:
            logger.info("📚 [MODULES] Sin módulos disponibles, retornando []")
            return {"status": "success", "data": []}
        
        result = []
        state_list = state_repo.get_all()
        state_map = {s.id: s for s in state_list} if state_list else {}
        logger.debug(f"🔄 [STATES] {len(state_map)} estados en map")

        # Carga todas las issues en un solo query y las agrupa por module_id
        issues_map = module_repo.get_issues_map()

        for m in modules:
            try:
                issues = issues_map.get(m.id, [])
                total = len(issues)

                completed = 0
                for issue in issues:
                    state = state_map.get(issue.state_id)
                    if state and (state.group == 'completed' or state.name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE']):
                        completed += 1

                progress = round((completed / total * 100), 1) if total > 0 else 0
                
                result.append({
                    "id": m.id,
                    "name": m.name,
                    "description": m.description or "",
                    "totalIssues": total,
                    "completedIssues": completed,
                    "progressPercentage": progress,
                    "syncDate": m.sync_date.replace(tzinfo=timezone.utc).isoformat() if m.sync_date else None
                })
            except Exception as module_error:
                logger.error(f"❌ [MODULES] Error procesando módulo {m.id}: {str(module_error)}", exc_info=True)
                try:
                    result.append({
                        "id": m.id,
                        "name": m.name or "Unknown",
                        "description": getattr(m, 'description', None) or "",
                        "totalIssues": 0,
                        "completedIssues": 0,
                        "progressPercentage": 0,
                        "syncDate": m.sync_date.replace(tzinfo=timezone.utc).isoformat() if hasattr(m, 'sync_date') and m.sync_date else None,
                        "error": str(module_error)
                    })
                except:
                    pass
        # Ordenar: Por progreso (Desc) y luego por nombre (Asc)
        result.sort(key=lambda x: (-x['progressPercentage'], x['name'].lower()))
        
        logger.info(f"📚 [MODULES] GET /modules - {len(result)}/{len(modules)} módulos retornados exitosamente")
        return {"status": "success", "data": result}
    except Exception as e:
        logger.error(f"❌ Error en GET /modules: {str(e)}", exc_info=True)
        # Si todo falla, retornar 500 pero con mensaje descriptivo
        raise HTTPException(status_code=500, detail=f"Error obteniendo módulos: {str(e)}")

@router.get("/modules/{module_id}/issues")
async def get_module_issues(
    module_id: str,
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """Retorna issues de un módulo específico"""
    try:
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        module = module_repo.get_by_id(module_id)
        if not module:
            logger.warning(f"⚠️ [MODULES] Módulo no encontrado: {module_id}")
            raise HTTPException(status_code=404, detail="Módulo no encontrado")

        from app.repositories.plane import ProjectIssueRepository as _IssueRepo
        module_issues = _IssueRepo(db).get_by_module(module_id)

        state_map = {s.id: {"name": s.name, "group": s.group} for s in state_repo.get_all()}

        issues = []
        for issue in module_issues:
            state_info = state_map.get(issue.state_id, {"name": "Unknown", "group": "backlog"})
            issues.append({
                "id": issue.id,
                "sequenceId": issue.sequence_id,
                "displayId": f"{issue.project_identifier}-{issue.sequence_id}" if issue.project_identifier else str(issue.sequence_id),
                "name": issue.name,
                "state": state_info["name"],
                "statusGroup": state_info["group"],
                "priority": issue.priority,
                "labels": _serialize_labels(getattr(issue, 'labels', None)),
                "assignees": [a.get("display_name", "") for a in (issue.assignees or [])],
                "updatedAt": issue.updated_at_plane.replace(tzinfo=timezone.utc).isoformat() if issue.updated_at_plane else None
            })
        
        logger.info(f"🔗 [MODULES] GET /modules/{module_id}/issues - {len(issues)} issues retornadas")
        return {
            "status": "success",
            "data": {
                "module": {"id": module.id, "name": module.name},
                "issues": issues,
                "total": len(issues),
                "completed": sum(1 for i in issues if i.get("statusGroup") == "completed")
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error en GET /modules/{module_id}/issues: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/modules/{module_id}/stats")
async def get_module_stats(
    module_id: str,
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """Estadísticas detalladas de un módulo"""
    try:
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        module = module_repo.get_by_id(module_id)
        if not module:
            logger.warning(f"⚠️ [MODULES] Módulo no encontrado para stats: {module_id}")
            raise HTTPException(status_code=404, detail="Módulo no encontrado")

        from app.repositories.plane import ProjectIssueRepository as _IssueRepo2
        module_issues_stats = _IssueRepo2(db).get_by_module(module_id)

        state_map = {s.id: s for s in state_repo.get_all()}

        stats = {
            "total": len(module_issues_stats),
            "byState": {},
            "byPriority": {},
            "completed": 0,
            "inProgress": 0,
            "blocked": 0
        }

        for issue in module_issues_stats:
            state = state_map.get(issue.state_id)
            if state:
                state_name = state.name
                stats["byState"][state_name] = stats["byState"].get(state_name, 0) + 1
                
                if state.group == "completed":
                    stats["completed"] += 1
                elif state.group == "started":
                    stats["inProgress"] += 1
            
            # Check for BLOCKED label
            if issue.labels and any(l.get("name", "").upper() == "BLOCKED" for l in issue.labels):
                stats["blocked"] += 1
            
            # Priority count
            if issue.priority:
                stats["byPriority"][issue.priority] = stats["byPriority"].get(issue.priority, 0) + 1
        
        stats["progressPercentage"] = (stats["completed"] / stats["total"] * 100) if stats["total"] > 0 else 0
        
        logger.info(f"📊 [MODULES] GET /modules/{module_id}/stats - {stats['total']} issues analizadas")
        return {
            "status": "success",
            "data": {
                "module": {"id": module.id, "name": module.name},
                "stats": stats
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error en GET /modules/{module_id}/stats: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/debug/modules")
async def debug_modules(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """
    Endpoint de DEBUG para diagnosticar problemas con módulos.
    Retorna:
    - Raw data de Plane API
    - Módulos detectados
    - Mapeo module_id -> nombre
    - Comparación con BD local
    """
    try:
        from app.services.plane_client import plane_client
        from app.repositories.plane import ProjectIssueRepository
        
        logger.info("🔍 [DEBUG] Starting module diagnostics...")
        
        # 1. Fetch modules desde Plane API
        plane_modules = await plane_client.fetch_modules()
        mod_id_to_name = {m.id: m.name for m in plane_modules}
        
        logger.debug(f"📊 [DEBUG] Modules from Plane: {len(plane_modules)}")
        
        # 2. Fetch issues para ver module_ids
        plane_issues = await plane_client.fetch_issues()
        module_ids_found = set()
        issues_with_modules = 0
        
        for issue in plane_issues:
            if issue.module_ids:
                issues_with_modules += 1
                for mid in issue.module_ids:
                    module_ids_found.add(mid)
        
        logger.debug(f"📋 [DEBUG] Issues with module_ids: {issues_with_modules}/{len(plane_issues)}")
        logger.debug(f"📋 [DEBUG] Unique module_ids in issues: {module_ids_found}")
        
        # 3. Check database
        module_repo = ProjectModuleRepository(db)
        db_modules = module_repo.get_all()
        
        logger.debug(f"📊 [DEBUG] Modules in DB: {len(db_modules)}")
        
        # 4. Análisis de etiquetas MOD:
        label_modules = set()
        for issue in plane_issues:
            if issue.label_details:
                for label in issue.label_details:
                    if label.name.startswith("MOD:"):
                        label_modules.add(label.name.replace("MOD:", "").strip())
        
        logger.debug(f"📋 [DEBUG] Modules from labels: {label_modules}")
        
        return {
            "status": "success",
            "data": {
                "plane_api": {
                    "modules_count": len(plane_modules),
                    "modules": [{"id": m.id, "name": m.name} for m in plane_modules],
                    "module_id_to_name_map": mod_id_to_name,
                    "issues_total": len(plane_issues),
                    "issues_with_module_ids": issues_with_modules,
                    "unique_module_ids_found": list(module_ids_found),
                    "unresolved_module_ids": list(module_ids_found - set(mod_id_to_name.keys()))
                },
                "labels_analysis": {
                    "modules_from_labels": list(label_modules)
                },
                "database": {
                    "modules_count": len(db_modules),
                    "modules": [{"id": m.id, "name": m.name} for m in db_modules]
                },
                "diagnostics": {
                    "plane_modules_empty": len(plane_modules) == 0,
                    "no_module_ids_in_issues": issues_with_modules == 0,
                    "all_module_ids_resolved": len(module_ids_found - set(mod_id_to_name.keys())) == 0,
                    "recommendation": (
                        "✅ All good!" if (len(plane_modules) > 0 and issues_with_modules > 0) 
                        else "❌ Check: modules endpoint not working" if len(plane_modules) == 0
                        else "⚠️ Check: issues have no module_ids" if issues_with_modules == 0
                        else "⚠️ Check: some module_ids not resolved"
                    )
                }
            }
        }
    except Exception as e:
        logger.error(f"❌ Error in debug endpoint: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/sync")
async def trigger_sync(
    current_user: User = Depends(get_current_user),
    sync_service: SyncService = Depends(get_sync_service)
):
    try:
        logger.info("📡 [SYNC] Sincronización manual iniciada")
        await sync_service.sync_project_data()
        # Invalidar caché de check-updates para que el siguiente poll sea fresco
        _check_updates_cache["ts"] = 0.0
        return {
            "status": "success",
            "message": "Sincronización completada exitosamente.",
            "data": {"status": "completed"}
        }
    except Exception as e:
        logger.error(f"❌ Fallo al realizar sync: {str(e)}")
        raise HTTPException(status_code=500, detail="Error en sincronización")

@router.get("/check-updates")
async def check_updates(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """
    Ligero polling para detectar si hay cambios recientes en Plane.
    Compara la fecha de actualización más reciente de la API vs la BD local.
    """
    try:
        from app.services.plane_client import plane_client
        from datetime import datetime

        has_changes = False
        # Usar caché para no llamar a Plane API en cada poll del frontend
        now = _time.time()
        if _check_updates_cache["latest"] is not None and (now - _check_updates_cache["ts"]) < _CHECK_UPDATES_TTL:
            latest_api_update_str = _check_updates_cache["latest"]
        else:
            latest_api_update_str = await plane_client.fetch_latest_update()
            _check_updates_cache["latest"] = latest_api_update_str
            _check_updates_cache["ts"] = now
        
        if latest_api_update_str:
            api_date = datetime.fromisoformat(latest_api_update_str.replace("Z", "+00:00")).replace(tzinfo=None)
            
            # Comparar con el último de DB local
            from app.repositories.plane import ProjectIssueRepository
            repo = ProjectIssueRepository(db)
            recent_db = repo.get_recent(1)
            
            if recent_db:
                db_date = recent_db[0].updated_at_plane.replace(tzinfo=None) if recent_db[0].updated_at_plane else None
                
                # Si API es estrictamente más reciente que DB (con margen de 1 seg por desfaces)
                if db_date and (api_date - db_date).total_seconds() > 1:
                    has_changes = True
                    
        return {
            "status": "success", 
            "data": {
                "has_changes": has_changes, 
                "latest_update": latest_api_update_str
            }
        }
    except Exception as e:
        logger.error(f"❌ Fallo check_updates: {str(e)}")
        return {"status": "success", "data": {"has_changes": False}}


@router.get("/tasks-by-module")
async def get_tasks_by_module(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
    plane_service: PlaneService = Depends(get_plane_service)
):
    """
    Retorna tareas agrupadas por módulo con estadísticas.
    
    Response:
    {
        "modules": [
            {
                "id": "module_id",
                "name": "Análisis de OS",
                "total_tasks": 15,
                "completed_tasks": 8,
                "progress_percentage": 53.3,
                "tasks": [...]
            }
        ],
        "total_tasks": 120,
        "total_modules": 6,
        "last_sync": "2026-04-01T18:22:34Z"
    }
    """
    try:
        logger.info("🚀 GET /tasks-by-module iniciado")
        
        try:
            module_repo = ProjectModuleRepository(db)
            state_repo = ProjectStateRepository(db)
            
            modules = module_repo.get_all()
            if not modules:
                logger.warning("⚠️ Sin módulos en BD")
                return {
                    "status": "success",
                    "modules": [],
                    "total_tasks": 0,
                    "total_modules": 0,
                    "last_sync": datetime.now(timezone.utc).isoformat()
                }
            
            state_list = state_repo.get_all()
            state_map = {s.id: s for s in state_list} if state_list else {}

        except Exception as repo_err:
            logger.error(f"❌ Error obteniendo repos: {repo_err}", exc_info=True)
            raise HTTPException(status_code=500, detail=f"Error BD: {str(repo_err)}")

        # Carga todas las issues en un solo query y las agrupa por module_id
        issues_map_tbm = module_repo.get_issues_map()

        result_modules = []
        total_tasks = 0

        for module in modules:
            try:
                logger.debug(f"Procesando módulo: {module.id}")

                tasks = issues_map_tbm.get(module.id, [])
                
                # Calcular completadas con método centralizado
                completed = 0
                for task in tasks:
                    try:
                        state_id = getattr(task, 'state_id', None)
                        state = state_map.get(state_id)
                        if state and (state.group == 'completed' or state.name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE']):
                            completed += 1
                    except:
                        pass
                
                # Mapear tareas
                tasks_data = []
                for task in tasks:
                    try:
                        state_obj = state_map.get(getattr(task, 'state_id', None))
                        
                        task_data = {
                            "id": getattr(task, 'id', 'unknown'),
                            "sequenceId": getattr(task, 'sequence_id', None),
                            "displayId": f"{getattr(task, 'project_identifier', '')}-{getattr(task, 'sequence_id', '')}" if getattr(task, 'project_identifier', None) else str(getattr(task, 'sequence_id', '')),
                            "name": getattr(task, 'name', 'Unnamed'),
                            "priority": getattr(task, 'priority', None),
                            "cycle": getattr(task, 'cycle_name', None) if hasattr(task, 'cycle_name') else None,
                            "cycleId": getattr(task, 'cycle_id', None) if hasattr(task, 'cycle_id') else None,
                            "labels": _serialize_labels(getattr(task, 'labels', None)),
                            "startDate": task.start_date.replace(tzinfo=timezone.utc).isoformat() if hasattr(task, 'start_date') and task.start_date else None,
                            "dueDate": task.due_date.replace(tzinfo=timezone.utc).isoformat() if hasattr(task, 'due_date') and task.due_date else None,
                            "state": state_obj.name if state_obj else "Unknown",
                            "stateId": getattr(task, 'state_id', None),
                            "statusGroup": state_obj.group if state_obj else "backlog",
                            "assignees": [
                                (a.get("display_name") or a.get("email") or str(a))
                                if isinstance(a, dict) else str(a)
                                for a in (getattr(task, 'assignees', None) or [])
                            ],
                            "updatedAt": task.updated_at_plane.replace(tzinfo=timezone.utc).isoformat() if hasattr(task, 'updated_at_plane') and task.updated_at_plane else None
                        }
                        tasks_data.append(task_data)
                    except Exception as task_map_err:
                        logger.warning(f"⚠️ Error mapeando tarea: {task_map_err}")
                
                total_tasks += len(tasks)
                progress = round((completed / len(tasks) * 100), 1) if len(tasks) > 0 else 0
                
                result_modules.append({
                    "id": getattr(module, 'id', 'unknown'),
                    "name": getattr(module, 'name', 'Unknown'),
                    "description": getattr(module, 'description', None) or "",
                    "totalIssues": len(tasks),
                    "completedIssues": completed,
                    "progressPercentage": progress,
                    "tasks": tasks_data
                })
                
            except Exception as module_err:
                logger.error(f"❌ Error procesando módulo {getattr(module, 'id', '?')}: {module_err}", exc_info=True)
        
        # Ordenar: Por progreso (Desc) y luego por nombre (Asc)
        result_modules.sort(key=lambda x: (-x['progressPercentage'], x['name'].lower()))
        
        logger.info(f"✅ GET /tasks-by-module: {len(result_modules)} módulos, {total_tasks} tareas")
        
        return {
            "status": "success",
            "modules": result_modules,
            "total_tasks": total_tasks,
            "total_modules": len(result_modules),
            "last_sync": datetime.now(timezone.utc).isoformat()
        }
    except Exception as e:
        logger.error(f"❌ Error en GET /tasks-by-module: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/tasks-by-module/filter")
async def get_tasks_filtered(
    module_id: Optional[str] = None,
    priority: Optional[str] = None,
    cycle_id: Optional[str] = None,
    label: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """
    Retorna tareas filtradas por priority, cycle_id, labels.
    
    Query params:
    - module_id (optional): Filtrar a módulo específico
    - priority (optional): urgent, high, medium, low
    - cycle_id (optional): ID del ciclo/sprint
    - label (optional): Nombre del label
    
    Response: Idem a /tasks-by-module pero filtrado
    """
    try:
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        # Obtener módulos base
        if module_id:
            module = module_repo.get_by_id(module_id)
            if not module:
                raise HTTPException(status_code=404, detail="Módulo no encontrado")
            modules = [module]
        else:
            modules = module_repo.get_all()
        
        state_map = {s.id: s for s in state_repo.get_all()}

        # Carga todas las issues en un solo query y las agrupa por module_id
        from app.repositories.plane import ProjectIssueRepository as _IssueRepoFilter
        issues_map_filter = module_repo.get_issues_map()

        result_modules = []
        total_tasks = 0

        for module in modules:
            # Filtrar tareas de este módulo
            filtered_tasks = list(issues_map_filter.get(module.id, []))

            # Aplicar filtros (AND logic)
            if priority:
                filtered_tasks = [t for t in filtered_tasks if t.priority == priority]

            if cycle_id:
                filtered_tasks = [t for t in filtered_tasks if hasattr(t, 'cycle_id') and t.cycle_id == cycle_id]

            if label:
                # labels es lista de dicts {name, color}
                filtered_tasks = [
                    t for t in filtered_tasks
                    if any((l.get("name") if isinstance(l, dict) else l) == label for l in (t.labels or []))
                ]
            
            # Calcular completadas con validación mejorada
            completed = 0
            for task in filtered_tasks:
                state = state_map.get(task.state_id)
                if state and (state.group == 'completed' or state.name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE']):
                    completed += 1
            
            # Mapear tareas filtradas
            tasks_data = []
            for task in filtered_tasks:
                state = state_map.get(task.state_id)
                # 🔴 FIX: cycle_id y cycle_name pueden no existir en BD
                cycle_name = getattr(task, 'cycle_name', None) if hasattr(task, 'cycle_name') else None
                cycle_id_val = getattr(task, 'cycle_id', None) if hasattr(task, 'cycle_id') else None
                
                tasks_data.append({
                    "id": task.id,
                    "sequenceId": task.sequence_id,
                    "displayId": f"{task.project_identifier}-{task.sequence_id}" if getattr(task, 'project_identifier', None) else str(task.sequence_id),
                    "name": task.name,
                    "priority": task.priority,
                    "cycle": cycle_name,
                    "cycleId": cycle_id_val,
                    "labels": _serialize_labels(task.labels),
                    "startDate": task.start_date.replace(tzinfo=timezone.utc).isoformat() if task.start_date else None,
                    "dueDate": task.due_date.replace(tzinfo=timezone.utc).isoformat() if task.due_date else None,
                    "state": state.name if state else "Unknown",
                    "stateId": task.state_id,
                    "statusGroup": state.group if state else "backlog",
                    "assignees": [
                        (a.get("display_name") or a.get("email") or str(a))
                        if isinstance(a, dict) else str(a)
                        for a in (task.assignees or [])
                    ],
                    "updatedAt": task.updated_at_plane.replace(tzinfo=timezone.utc).isoformat() if task.updated_at_plane else None
                })
            
            total_tasks += len(filtered_tasks)
            progress = round((completed / len(filtered_tasks) * 100), 1) if len(filtered_tasks) > 0 else 0
            
            if len(filtered_tasks) > 0 or not module_id:
                result_modules.append({
                    "id": module.id,
                    "name": module.name,
                    "description": module.description,
                    "totalIssues": len(filtered_tasks),
                    "completedIssues": completed,
                    "progressPercentage": progress,
                    "tasks": tasks_data
                })
        
        filters_applied = {
            "priority": priority,
            "cycle_id": cycle_id,
            "label": label,
            "module_id": module_id
        }
        
        logger.info(f"🔍 [TASKS] GET /tasks-by-module/filter - Filtros: {filters_applied}, {total_tasks} tareas retornadas")
        
        return {
            "status": "success",
            "modules": result_modules,
            "total_tasks": total_tasks,
            "total_modules": len(result_modules),
            "filters_applied": filters_applied,
            "last_sync": datetime.now(timezone.utc).isoformat()
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error en GET /tasks-by-module/filter: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/filter-options")
async def get_filter_options(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
    plane_service: PlaneService = Depends(get_plane_service)
):
    """
    Retorna todas las opciones disponibles para filtros (cycles, labels, priorities).
    Usado para poblar dropdowns en frontend.
    
    Response:
    {
        "priorities": ["urgent", "high", "medium", "low"],
        "cycles": [
            {"id": "cycle_uuid", "name": "Sprint 5"},
            {"id": "cycle_uuid2", "name": "Sprint 6"}
        ],
        "labels": ["backend", "api", "testing", "frontend", "database"]
    }
    """
    try:
        issue_repo = ProjectIssueRepository(db)
        plane_service = PlaneService(db)
        all_issues = issue_repo.get_all()
        
        # ✅ Usar métodos centralizados
        priorities = plane_service.extract_priorities_from_issues(all_issues)
        cycles = plane_service.extract_cycles_from_issues(all_issues)
        labels = plane_service.extract_labels_from_issues(all_issues)
        
        # Ordenar y retornar
        result = {
            "priorities": sorted(list(priorities)),
            "cycles": [
                {"id": cid, "name": cname}
                for cid, cname in sorted(cycles.items(), key=lambda x: x[1])
            ],
            "labels": sorted(labels, key=lambda x: x['name'])
        }
        
        logger.info(f"📊 [FILTER] GET /filter-options - {len(priorities)} priorities, {len(cycles)} cycles, {len(labels)} labels")
        
        return {
            "status": "success",
            "data": result
        }
    except Exception as e:
        logger.error(f"❌ Error en GET /filter-options: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/config")
async def get_system_config(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """Retorna la configuración actual del sistema"""
    try:
        repo = SystemConfigRepository(db)
        configs = repo.get_all()
        return {"status": "success", "data": configs}
    except Exception as e:
        logger.error(f"Error en GET /config: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.patch("/config/plane")
async def update_plane_config(
    config_update: PlaneConfigUpdate,
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db)
):
    """Actualiza la configuración de conexión a Plane"""
    try:
        repo = SystemConfigRepository(db)
        if config_update.base_url:
            repo.set_config("PLANE_BASE_URL", config_update.base_url, "URL base de la instancia de Plane")
        if config_update.api_key:
            repo.set_config("PLANE_API_KEY", config_update.api_key, "API Key para autenticación")
        if config_update.workspace_slug:
            repo.set_config("PLANE_WORKSPACE_SLUG", config_update.workspace_slug, "Slug del Workspace")
        if config_update.project_id:
            repo.set_config("PLANE_PROJECT_ID", config_update.project_id, "ID del Proyecto")
            
        return {"status": "success", "message": "Configuración actualizada correctamente"}
    except Exception as e:
        logger.error(f"Error en PATCH /config/plane: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/config/test-connection")
async def test_plane_connection(
    current_user: User = Depends(get_current_user),
    plane_service: PlaneService = Depends(get_plane_service)
):
    """Prueba la conexión con Plane usando la configuración actual"""
    try:
        success = await plane_service.test_connection()
        return {"status": "success", "connected": success}
    except Exception as e:
        return {"status": "error", "connected": False, "message": str(e)}


@router.get("/config/auth-probe")
async def probe_plane_auth(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
):
    """
    Diagnóstico completo: prueba todos los métodos de auth posibles con el token actual.
    Útil para identificar si el token es inválido o si solo cambia el header.
    """
    from app.services.plane_client import plane_client
    from app.repositories.plane import SystemConfigRepository
    from app.core.config import settings

    cfg = SystemConfigRepository(db)
    resolved_key = cfg.get_value("PLANE_API_KEY") or settings.PLANE_API_KEY
    resolved_url = cfg.get_value("PLANE_BASE_URL") or settings.PLANE_BASE_URL
    resolved_ws = cfg.get_value("PLANE_WORKSPACE_SLUG") or settings.PLANE_WORKSPACE_SLUG
    resolved_pid = cfg.get_value("PLANE_PROJECT_ID") or settings.PLANE_PROJECT_ID

    plane_client.reconfigure(
        base_url=resolved_url,
        api_key=resolved_key,
        workspace_slug=resolved_ws,
        project_id=resolved_pid,
    )

    result = await plane_client.test_auth()
    result["config_source"] = {
        "api_key_from_firestore": cfg.get_value("PLANE_API_KEY") is not None,
        "base_url": resolved_url,
        "workspace": resolved_ws,
        "project_id": resolved_pid,
    }
    return {"status": "success", "data": result}


# ─────────────────────────────────────────────────────────────────
# FASE 2 — Achievement Tracker
# ─────────────────────────────────────────────────────────────────

@router.get("/achievements")
async def get_achievements(
    regenerate: bool = False,
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
):
    """
    Retorna el resumen de logros del proyecto en 3 horizontes temporales
    junto con la narrativa generada por Claude API.

    - short_term  → logros del ciclo actual
    - medium_term → tendencia y proyección (últimos 5 snapshots)
    - long_term   → avance histórico global
    - narrative   → texto en español generado por Claude Haiku
    """
    try:
        from app.services.achievements_service import AchievementsService
        service = AchievementsService(db)
        summary = await service.get_summary(regenerate_narrative=regenerate)
        return {"status": "success", "data": summary}
    except Exception as e:
        logger.error(f"Error en GET /achievements: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/achievements/snapshot")
async def force_snapshot(
    current_user: User = Depends(get_current_user),
    db: Client = Depends(get_db),
):
    """Fuerza la generación de un snapshot de logros de forma manual."""
    try:
        from app.services.achievements_service import AchievementsService
        snapshot = await AchievementsService(db).generate_snapshot()
        return {"status": "success", "data": snapshot}
    except Exception as e:
        logger.error(f"Error en POST /achievements/snapshot: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

