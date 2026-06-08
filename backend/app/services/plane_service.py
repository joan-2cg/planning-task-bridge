from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from google.cloud.firestore import Client
from app.services.plane_client import plane_client
from app.repositories.plane import ProjectIssueRepository, ProjectStateRepository, ProjectModuleRepository, SystemConfigRepository
from app.schemas.plane import PlaneProjectStats, ModuleStat

class PlaneService:
    def __init__(self, db: Client):
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)
        self.config_repo = SystemConfigRepository(db)

    def _refresh_plane_client(self):
        from app.core.config import settings
        import logging
        log = logging.getLogger(__name__)
        resolved_key = self.config_repo.get_value("PLANE_API_KEY") or settings.PLANE_API_KEY
        plane_client.reconfigure(
            base_url=self.config_repo.get_value("PLANE_BASE_URL") or settings.PLANE_BASE_URL,
            api_key=resolved_key,
            workspace_slug=self.config_repo.get_value("PLANE_WORKSPACE_SLUG") or settings.PLANE_WORKSPACE_SLUG,
            project_id=self.config_repo.get_value("PLANE_PROJECT_ID") or settings.PLANE_PROJECT_ID,
        )
        masked = f"{resolved_key[:12]}..." if resolved_key else "(VACÍO)"
        log.debug(f"🔑 [PLANE] Cliente reconfigurado — token: {masked}")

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
            self._refresh_plane_client()
            result = await plane_client.test_auth()
            return result.get("authenticated", False)
        except Exception:
            return False


    async def get_project_analytics(self) -> PlaneProjectStats:
        """
        HU-07: Genera analíticas detalladas por Módulo Legal.
        Utiliza el motor de analíticas puro para coherencia técnica.
        """
        from app.core.analytics import summarize_project
        
        issues = self.issue_repo.get_all()
        modules = self.module_repo.get_all()
        states = self.state_repo.get_all()
        
        # 1. Definición de Módulos REALES (Todos los de Plane menos basura conocida)
        all_real_modules = [m for m in modules if "fallo" not in m.name.lower() and "general" not in m.name.lower()]
        
        # 2. Definición de Módulos ACTIVOS (Tienen tareas asignadas)
        module_mapping = await self._get_issue_to_module_map(all_real_modules)
        active_modules = [m for m in all_real_modules if len(module_mapping["mod_to_issues"].get(m.name, [])) > 0]
        
        if not issues:
            return PlaneProjectStats(
                totalIssues=0, 
                totalModules=len(all_real_modules),
                stateDistribution={}, 
                priorityDistribution={}, 
                progressPercentage=0, 
                moduleStats=[]
            )

        state_map = {s.id: s for s in states}
        module_id_to_name = {m.id: m.name for m in modules}

        # Transformación de datos de BD a formato esperado por el motor de analíticas (Puro)
        mapped_issues = []
        for issue in issues:
            state = state_map.get(issue.state_id)
            state_name = state.name if state else "Unknown"
            state_group = state.group if state else ""

            # Lógica de negocio para "Completado"
            is_completed = state_group == 'completed' or state_name.upper() in ['CERTIFIED', 'CERTIFICADO', 'DONE']

            # Obtener nombres de módulos desde module_ids (Firestore)
            mod_names = [module_id_to_name[mid] for mid in (issue.module_ids or []) if mid in module_id_to_name]
            
            mapped_issues.append({
                "state_name": state_name,
                "priority": issue.priority,
                "is_completed": is_completed,
                "module_names": mod_names
            })

        mapped_modules = [{"id": m.id, "name": m.name} for m in active_modules]
        
        # Llamada al motor de lógica pura (Solo para módulos activos con tareas)
        analytics = summarize_project(mapped_issues, mapped_modules)
        
        # Inyectar el total real de módulos (activos + inactivos) para el Grid
        analytics["totalModules"] = len(all_real_modules)
        
        return PlaneProjectStats(**analytics)

    async def get_recent_issues(self, limit: int = 15):
        self._refresh_plane_client()
        import asyncio
        plane_issues, plane_states, plane_modules, raw_labels = await asyncio.gather(
            plane_client.fetch_issues(force_fresh=True),
            plane_client.fetch_states(),
            plane_client.fetch_modules(),
            plane_client.fetch_labels()
        )
        # Catálogo de etiquetas para resolución de IDs
        label_map = {l["id"]: {"name": l["name"], "color": l["color"]} for l in raw_labels}
        
        # Cruce de datos en tiempo real: Obtener qué tarea pertenece a qué módulo
        module_mapping = await self._get_issue_to_module_map(plane_modules)
        issue_to_module_names = module_mapping["issue_to_mods"]
        
        mod_id_to_name = {m.id: m.name for m in plane_modules}
        state_map = {s.id: {"name": s.name, "group": s.group} for s in plane_states}
        
        # Sort issues by updated_at descending
        sorted_issues = sorted(
            plane_issues, 
            key=lambda i: getattr(i, 'updated_at', datetime.min) or datetime.min, 
            reverse=True
        )
        recent = sorted_issues[:limit]

        result = []
        for i in recent:
            # Resolver etiquetas usando IDs si label_details está vacío
            resolved_labels = [{"name": l.name, "color": l.color or "#94a3b8"} for l in (i.label_details or [])]
            if not resolved_labels and hasattr(i, 'labels'):
                for lid in (i.labels or []):
                    if lid in label_map:
                        resolved_labels.append(label_map[lid])

            result.append({
                "id": i.id,
                "displayId": f"{i.project_detail.get('identifier')}-{i.sequence_id}" if getattr(i, 'project_detail', None) and isinstance(i.project_detail, dict) else str(i.sequence_id),
                "sequenceId": i.sequence_id,
                "name": i.name,
                "status": state_map.get(i.state_id or i.state, {}).get("name", "Unknown"),
                "statusGroup": state_map.get(i.state_id or i.state, {}).get("group", "backlog"),
                "priority": i.priority,
                "labels": resolved_labels,
                "modules": issue_to_module_names.get(i.id, self._detect_issue_modules(i, mod_id_to_name)),
                "updatedAt": i.updated_at.replace(tzinfo=timezone.utc).isoformat() if hasattr(i, 'updated_at') and i.updated_at else None
            })
        return result

    def _detect_issue_modules(self, issue: Any, mod_id_to_name: Dict[str, str]) -> List[str]:
        """
        Lógica unificada y robusta para detectar a qué módulos pertenece una tarea.
        Prioridad: 1. IDs de módulos oficiales, 2. Etiquetas MOD:, 3. "General"
        """
        # 1. Por IDs de módulos (Oficial en Plane)
        m_ids = getattr(issue, 'module_ids', []) or []
        m_names = [mod_id_to_name.get(mid) for mid in m_ids if mid in mod_id_to_name]
        
        # 2. Por Etiquetas (MOD: Nombre del Módulo)
        if hasattr(issue, 'label_details') and issue.label_details:
            label_mods = [l.name.replace('MOD:', '').strip() for l in issue.label_details if l.name.startswith('MOD:')]
            for lm in label_mods:
                if lm not in m_names:
                    m_names.append(lm)
        
        # 3. Fallback a General si no se detecta nada
        if not m_names:
            return ["General"]
            
        return m_names

    async def _get_issue_to_module_map(self, modules: List) -> Dict[str, Any]:
        """
        Crea un mapa cruzado consultando el endpoint de module-issues para cada módulo.
        Retorna un objeto con dos mapas:
        - issue_to_mods: {issue_id: [nombres_modulos]}
        - mod_to_issues: {nombre_modulo: [ids_issues]}
        """
        import asyncio
        issue_to_mods = {}
        mod_to_issues = {}
        
        async def fetch_module_issues(module):
            endpoint = f"modules/{module.id}/module-issues"
            issues_in_mod = await plane_client._fetch_all_pages(endpoint)
            mod_to_issues[module.name] = []
            for im in issues_in_mod:
                i_id = im.get('issue') if isinstance(im.get('issue'), str) else im.get('id')
                if i_id:
                    mod_to_issues[module.name].append(i_id)
                    if i_id not in issue_to_mods: issue_to_mods[i_id] = []
                    if module.name not in issue_to_mods[i_id]:
                        issue_to_mods[i_id].append(module.name)

        await asyncio.gather(*[fetch_module_issues(m) for m in modules])
        return {"issue_to_mods": issue_to_mods, "mod_to_issues": mod_to_issues}

    async def get_issues_by_module(self, module_name: str) -> Any:
        from app.schemas.plane import KanbanBoard, KanbanIssue
        import asyncio
        self._refresh_plane_client()
        plane_issues, plane_states, plane_modules, raw_labels = await asyncio.gather(
            plane_client.fetch_issues(force_fresh=True),
            plane_client.fetch_states(),
            plane_client.fetch_modules(),
            plane_client.fetch_labels()
        )
        
        # Catálogo de etiquetas para resolución de IDs
        label_map = {l["id"]: {"name": l["name"], "color": l["color"]} for l in raw_labels}
        
        mod_id_to_name = {m.id: m.name for m in plane_modules}
        state_map = {s.id: s for s in plane_states}
        board = KanbanBoard(module_name=module_name)
        
        for issue in plane_issues:
            # 🛡️ Identificación de módulos dinámica y unificada
            m_names = self._detect_issue_modules(issue, mod_id_to_name)
            
            # Filtro Lógico
            is_general = "General" in m_names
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

            # RESOLUCIÓN DE ETIQUETAS
            resolved_labels = [{"name": l.name, "color": l.color or "#94a3b8"} for l in (issue.label_details or [])]
            if not resolved_labels and hasattr(issue, 'labels'):
                for lid in (issue.labels or []):
                    if lid in label_map:
                        resolved_labels.append(label_map[lid])

            kanban_issue = KanbanIssue(
                id=issue.id, 
                sequenceId=issue.sequence_id,
                displayId=display_id,
                name=issue.name,
                priority=issue.priority, 
                state=s_name, 
                statusGroup=s_group,
                assignees=[a.display_name for a in (issue.assignee_details or [])],
                labels=resolved_labels,
                updatedAt=issue.updated_at.replace(tzinfo=timezone.utc).isoformat() if hasattr(issue, 'updated_at') and issue.updated_at else None
            )
            
            # Lógica de Clasificación Infalible y alineada a Plane
            label_names = [l['name'].upper() for l in resolved_labels]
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
            if issue.module_ids:
                issue_modules = [mid for mid in issue.module_ids]  # IDs; caller should resolve if needed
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

    def extract_labels_from_issues(self, issues: List) -> List[Dict[str, str]]:
        labels_map = {} # name -> color
        for issue in issues:
            # Case 1: PlaneIssue objects from fetch_issues (API)
            if hasattr(issue, 'label_details') and issue.label_details:
                for label in issue.label_details:
                    if label and hasattr(label, 'name'):
                        labels_map[label.name] = getattr(label, 'color', '#94a3b8')
            # Case 2: ProjectIssue objects from DB (labels is JSON)
            elif isinstance(getattr(issue, 'labels', None), list):
                for label_item in issue.labels:
                    if isinstance(label_item, dict) and 'name' in label_item:
                        labels_map[label_item['name']] = label_item.get('color', '#94a3b8')
                    elif isinstance(label_item, str):
                        if label_item not in labels_map:
                            labels_map[label_item] = '#94a3b8'
        
        return [{"name": name, "color": color} for name, color in labels_map.items()]

    def extract_priorities_from_issues(self, issues: List) -> set:
        priorities = set()
        for issue in issues:
            priority = getattr(issue, 'priority', None)
            if priority:
                priorities.add(priority)
        return priorities

