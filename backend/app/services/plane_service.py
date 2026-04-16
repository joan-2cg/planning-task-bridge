from typing import List, Optional, Dict
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.services.plane_client import plane_client
from app.repositories.plane import ProjectIssueRepository, ProjectStateRepository, ProjectModuleRepository, SystemConfigRepository
from app.schemas.plane import PlaneProjectStats, ModuleStat

class PlaneService:
    def __init__(self, db: Session):
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)
        self.config_repo = SystemConfigRepository(db)

    async def get_plane_config(self) -> Dict[str, str]:
        """Obtiene la configuración de Plane priorizando la BD sobre el .env"""
        from app.core.config import settings
        
        return {
            "base_url": self.config_repo.get_value("PLANE_BASE_URL", settings.PLANE_BASE_URL),
            "api_key": self.config_repo.get_value("PLANE_API_KEY", settings.PLANE_API_KEY),
            "workspace_slug": self.config_repo.get_value("PLANE_WORKSPACE_SLUG", settings.PLANE_WORKSPACE_SLUG),
            "project_id": self.config_repo.get_value("PLANE_PROJECT_ID", settings.PLANE_PROJECT_ID)
        }

    async def test_connection(self) -> bool:
        """Prueba la conexión con Plane usando la configuración actual"""
        try:
            config = await self.get_plane_config()
            # Actualizar el cliente con la config actual (si es necesario)
            import httpx
            headers = {"x-api-key": config["api_key"]}
            url = f"{config['base_url'].rstrip('/')}/api/v1/workspaces/{config['workspace_slug']}/projects/{config['project_id']}/"
            
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url, headers=headers)
                return response.status_code == 200
        except Exception:
            return False


    async def get_project_analytics(self) -> PlaneProjectStats:
        """
        HU-07: Genera analíticas detalladas por Módulo Legal.
        Utiliza relaciones many-to-many cuando están disponibles.
        """
        import asyncio
        issues = self.issue_repo.get_all()
        states = self.state_repo.get_all()
        
        if not issues:
            return PlaneProjectStats(totalIssues=0, stateDistribution={}, priorityDistribution={}, progressPercentage=0, moduleStats=[])

        total = len(issues)
        state_map = {s.id: s for s in states}
        
        state_dist = {}
        completed_count = 0
        
        # Diccionario para agrupar por cada módulo legal detectado
        modules_analysis: Dict[str, Dict] = {}

        for issue in issues:
            state = state_map.get(issue.state_id)
            state_name = state.name if state else "Unknown"
            state_group = state.group if state else ""
            
            # Determinamos si la tarea está completada (Certified o Completed)
            is_completed = state_group == 'completed' or state_name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE']
            if is_completed: completed_count += 1
            
            # Distribución general de estados
            state_dist[state_name] = state_dist.get(state_name, 0) + 1
            
            # --- AGREGACIÓN POR MÓDULO LEGAL ---
            # Prioridad: usar relaciones many-to-many si existen, sino JSON almacenado
            issue_modules = []
            
            # 1. Si hay relaciones many-to-many, usar sus nombres
            # Use eager-loaded relation if present (safe access)
            rel = getattr(issue, 'modules_rel', None)
            if rel:
                try:
                    issue_modules = [m.name for m in rel]
                except Exception:
                    issue_modules = []
            # 2. Sino, usar datos JSON antiguos (compatibilidad hacia atrás)
            elif isinstance(getattr(issue, 'modules', None), list) and issue.modules:
                issue_modules = issue.modules
            
            # 3. Si aún no hay módulos, usar "General" como default
            if not issue_modules:
                issue_modules = ["General"]
            
            for mod_name in issue_modules:
                if not mod_name: continue
                if mod_name not in modules_analysis:
                    modules_analysis[mod_name] = {"total": 0, "completed": 0}
                
                modules_analysis[mod_name]["total"] += 1
                if is_completed:
                    modules_analysis[mod_name]["completed"] += 1

        # Generamos la lista de estadísticas por módulo para la UI
        module_stats = []
        for name, data in modules_analysis.items():
            if name == "General":
                continue # General no es un módulo oficial
            if "fallos judiciales" in name.lower() or "fallo" in name.lower():
                continue # Ignorar el módulo erróneo
            
            percentage = round((data["completed"] / data["total"] * 100), 1) if data["total"] > 0 else 0
            module_stats.append(ModuleStat(
                name=name,
                totalIssues=data["total"],
                completedIssues=data["completed"],
                progressPercentage=percentage
            ))

        # Ordenar módulos: "General" siempre al final, los demás por nombre
        module_stats.sort(key=lambda x: (x.name == "General", x.name))

        total_modules_count = len(self.module_repo.get_all())

        return PlaneProjectStats(
            totalIssues=total,
            totalModules=total_modules_count,
            stateDistribution=state_dist,
            priorityDistribution={}, 
            progressPercentage=round((completed_count / total * 100), 1) if total > 0 else 0,
            moduleStats=module_stats
        )

    async def get_recent_issues(self, limit: int = 15):
        # Fetch directly from plane instead of DB to ensure REAL-TIME updates for Recent Activities
        import asyncio
        plane_issues, plane_states, plane_modules = await asyncio.gather(
            plane_client.fetch_issues(force_fresh=True),
            plane_client.fetch_states(),
            plane_client.fetch_modules()
        )
        mod_id_to_name = {m.id: m.name for m in plane_modules}
        state_map = {s.id: {"name": s.name, "group": s.group} for s in plane_states}
        
        # Sort issues by updated_at descending
        sorted_issues = sorted(
            plane_issues, 
            key=lambda i: getattr(i, 'updated_at', datetime.min) or datetime.min, 
            reverse=True
        )
        recent = sorted_issues[:limit]

        return [
            {
                "id": i.id,
                "displayId": f"{i.project_detail.get('identifier')}-{i.sequence_id}" if getattr(i, 'project_detail', None) and isinstance(i.project_detail, dict) else str(i.sequence_id),
                "sequenceId": i.sequence_id,
                "name": i.name,
                "status": state_map.get(i.state_id or i.state, {}).get("name", "Unknown"),
                "statusGroup": state_map.get(i.state_id or i.state, {}).get("group", "backlog"),
                "priority": i.priority,
                "modules": [mod_id_to_name.get(mid) for mid in i.module_ids if mid in mod_id_to_name] if hasattr(i, 'module_ids') and i.module_ids else ["General"],
                "updatedAt": i.updated_at.replace(tzinfo=timezone.utc).isoformat() if hasattr(i, 'updated_at') and i.updated_at else None
            } for i in recent
        ]

    async def get_issues_by_module(self, module_name: str):
        from app.schemas.plane import KanbanBoard, KanbanIssue
        import asyncio
        
        # Bypasseamos caché con TTL de 5s en fetch_issues
        plane_issues, plane_states, plane_modules = await asyncio.gather(
            plane_client.fetch_issues(force_fresh=True),
            plane_client.fetch_states(),
            plane_client.fetch_modules()
        )
        
        mod_id_to_name = {m.id: m.name for m in plane_modules}
        state_map = {s.id: s for s in plane_states}
        board = KanbanBoard(module_name=module_name)
        
        for issue in plane_issues:
            # 🛡️ Identificación de módulos (IDs oficiales + Labels)
            m_names = [mod_id_to_name.get(mid) for mid in issue.module_ids if mid in mod_id_to_name]
            if not m_names and issue.label_details:
                m_names = [l.name for l in issue.label_details if l.name.startswith('MOD:')]
            
            # Filtro Lógico
            is_general = len(m_names) == 0 or "General" in m_names
            if module_name == "General":
                if not is_general: continue
            elif module_name not in m_names:
                continue

            state = state_map.get(issue.state_id or issue.state)
            s_name = (state.name if state else "Backlog").upper()
            s_group = (state.group if state else "backlog").lower()
            
            proj_id = None
            if hasattr(issue, 'project_detail') and isinstance(issue.project_detail, dict):
                proj_id = issue.project_detail.get('identifier')
            
            display_id = f"{proj_id}-{issue.sequence_id}" if proj_id else str(issue.sequence_id)

            kanban_issue = KanbanIssue(
                id=issue.id, 
                sequenceId=issue.sequence_id,
                displayId=display_id,
                name=issue.name,
                priority=issue.priority, 
                state=s_name, 
                statusGroup=s_group,
                assignees=[a.display_name for a in (issue.assignee_details or [])],
                labels=[{"name": l.name, "color": l.color} for l in (issue.label_details or [])],
                updatedAt=issue.updated_at.replace(tzinfo=timezone.utc).isoformat() if hasattr(issue, 'updated_at') and issue.updated_at else None
            )
            
            # Lógica de Clasificación Infalible
            # Lógica de Clasificación Infalible y alineada a Plane
            label_names = [l.name.upper() for l in (issue.label_details or [])]
            is_blocked = "BLOCKED" in label_names or "BLOQUEADO" in label_names or s_name == 'BLOCKED'
            
            if is_blocked:
                board.blocked.append(kanban_issue)
            elif s_group == 'cancelled' or s_name in ['CANCELLED', 'CANCELADO']:
                board.cancelled.append(kanban_issue)
            elif s_group == 'completed' or s_name in ['CERTIFIED', 'CERTIFICADO', 'DONE']:
                board.certified.append(kanban_issue)
            elif s_name in ['IN REVIEW', 'REVISIÓN', 'EN REVISIÓN'] or 'REVIEW' in s_name:
                board.inReview.append(kanban_issue)
            elif s_group == 'started' or s_name in ['IN PROGRESS', 'EJECUCIÓN', 'PROGRESO', 'EN PROGRESO']:
                board.inProgress.append(kanban_issue)
            elif s_group == 'unstarted' or s_name in ['PLANNED', 'PLANEADO', 'PLANIFICADO', 'TODO']:
                board.planned.append(kanban_issue)
            else:
                board.backlog.append(kanban_issue)
                
        return board

    def calculate_module_completion_stats(self, issues: List, state_map: Dict) -> Dict[str, Dict]:
        """
        Centraliza el cálculo de estadísticas de módulos.
        Retorna: {module_name: {"total": int, "completed": int, "percentage": float}}
        """
        modules_stats = {}
        
        for issue in issues:
            state = state_map.get(issue.state_id)
            is_completed = state and (state.group == 'completed' or state.name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE'])
            
            # Obtener módulos del issue (con fallback a "General")
            issue_modules = []
            if hasattr(issue, 'modules_rel') and issue.modules_rel:
                issue_modules = [m.name for m in issue.modules_rel]
            elif isinstance(getattr(issue, 'modules', None), list) and issue.modules:
                issue_modules = issue.modules
            
            if not issue_modules:
                issue_modules = ["General"]
            
            # Agregar a estadísticas
            for mod_name in issue_modules:
                if mod_name not in modules_stats:
                    modules_stats[mod_name] = {"total": 0, "completed": 0}
                modules_stats[mod_name]["total"] += 1
                if is_completed:
                    modules_stats[mod_name]["completed"] += 1
        
        # Calcular porcentaje con redondeo consistente
        for mod_name in modules_stats:
            data = modules_stats[mod_name]
            data["percentage"] = round((data["completed"] / data["total"] * 100), 1) if data["total"] > 0 else 0
        
        return modules_stats

    def calculate_issue_stats_by_state(self, issues: List, state_map: Dict) -> Dict[str, int]:
        state_stats = {}
        for issue in issues:
            state = state_map.get(issue.state_id)
            state_name = state.name if state else "Unknown"
            state_stats[state_name] = state_stats.get(state_name, 0) + 1
        return state_stats

    def calculate_issue_stats_by_priority(self, issues: List) -> Dict[str, int]:
        priority_stats = {}
        for issue in issues:
            priority = issue.priority or "No priority"
            priority_stats[priority] = priority_stats.get(priority, 0) + 1
        return priority_stats

    def extract_cycles_from_issues(self, issues: List) -> Dict[str, str]:
        cycles = {}
        for issue in issues:
            cycle_id = getattr(issue, 'cycle_id', None)
            if cycle_id:
                cycle_name = getattr(issue, 'cycle_name', None) or f'Cycle {cycle_id[:8]}'
                if cycle_id not in cycles:
                    cycles[cycle_id] = cycle_name
        return cycles

    def extract_labels_from_issues(self, issues: List) -> set:
        labels = set()
        for issue in issues:
            if hasattr(issue, 'label_details') and issue.label_details:
                for label in issue.label_details:
                    if label and hasattr(label, 'name'):
                        labels.add(label.name)
            elif isinstance(getattr(issue, 'labels', None), list):
                for label_item in issue.labels:
                    if isinstance(label_item, dict) and 'name' in label_item:
                        labels.add(label_item['name'])
        return labels

    def extract_priorities_from_issues(self, issues: List) -> set:
        priorities = set()
        for issue in issues:
            priority = getattr(issue, 'priority', None)
            if priority:
                priorities.add(priority)
        return priorities

