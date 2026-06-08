from typing import List, Optional
from datetime import datetime
from google.cloud.firestore import Client
from app.models.plane import (
    ProjectIssue, ProjectState, ProjectModule, ProjectCycle,
    ProjectWorkspace, Project, SystemConfig
)
from app.models.user import User


# ─────────────────────────────────────────────
# Colecciones Firestore
# ─────────────────────────────────────────────
COL_ISSUES = "issues"
COL_MODULES = "modules"
COL_STATES = "states"
COL_CYCLES = "cycles"
COL_WORKSPACES = "workspaces"
COL_PROJECTS = "projects"
COL_CONFIG = "config"
COL_USERS = "users"


# ─────────────────────────────────────────────
# Issues
# ─────────────────────────────────────────────
class ProjectIssueRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_ISSUES)

    def get_all(self) -> List[ProjectIssue]:
        return [ProjectIssue.from_firestore(d.id, d.to_dict()) for d in self.col.stream()]

    def get_by_id(self, issue_id: str) -> Optional[ProjectIssue]:
        doc = self.col.document(issue_id).get()
        return ProjectIssue.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def get_recent(self, limit: int = 15) -> List[ProjectIssue]:
        docs = (
            self.col
            .order_by("updated_at_plane", direction="DESCENDING")
            .limit(limit)
            .stream()
        )
        return [ProjectIssue.from_firestore(d.id, d.to_dict()) for d in docs]

    def get_by_module(self, module_id: str) -> List[ProjectIssue]:
        docs = self.col.where("module_ids", "array_contains", module_id).stream()
        return [ProjectIssue.from_firestore(d.id, d.to_dict()) for d in docs]

    def create_or_update(self, issue_data: dict) -> ProjectIssue:
        issue_id = issue_data.get("id")
        issue_data["last_sync"] = datetime.utcnow().isoformat()
        payload = {k: v for k, v in issue_data.items() if k != "id"}
        # Serializar datetimes
        for field in ("start_date", "due_date", "created_at_plane",
                      "updated_at_plane", "completed_at_plane", "last_sync"):
            if payload.get(field) and isinstance(payload[field], datetime):
                payload[field] = payload[field].isoformat()
        self.col.document(issue_id).set(payload, merge=True)
        return ProjectIssue.from_firestore(issue_id, payload)

    def set_module_ids(self, issue_id: str, module_ids: List[str]):
        self.col.document(issue_id).update({"module_ids": module_ids})

    def delete_before(self, timestamp: datetime):
        docs = self.col.where("last_sync", "<", timestamp.isoformat()).stream()
        for doc in docs:
            doc.reference.delete()


# ─────────────────────────────────────────────
# States
# ─────────────────────────────────────────────
class ProjectStateRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_STATES)

    def get_all(self) -> List[ProjectState]:
        return [ProjectState.from_firestore(d.id, d.to_dict()) for d in self.col.stream()]

    def get_by_id(self, state_id: str) -> Optional[ProjectState]:
        doc = self.col.document(state_id).get()
        return ProjectState.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def create_or_update(self, state_data: dict) -> ProjectState:
        state_id = state_data.get("id")
        payload = {k: v for k, v in state_data.items() if k != "id"}
        self.col.document(state_id).set(payload, merge=True)
        return ProjectState.from_firestore(state_id, payload)


# ─────────────────────────────────────────────
# Modules
# ─────────────────────────────────────────────
class ProjectModuleRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_MODULES)

    def get_all(self) -> List[ProjectModule]:
        modules = [ProjectModule.from_firestore(d.id, d.to_dict()) for d in self.col.stream()]
        return [m for m in modules if "fallos judiciales" not in (m.name or "").lower()]

    def get_by_id(self, module_id: str) -> Optional[ProjectModule]:
        doc = self.col.document(module_id).get()
        return ProjectModule.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def get_with_issues(self, module_id: str) -> Optional[ProjectModule]:
        """Retorna el módulo con su lista de issues (ProjectIssue) populada."""
        module = self.get_by_id(module_id)
        if not module:
            return None
        issue_repo = ProjectIssueRepository(self.db)
        module._issues = issue_repo.get_by_module(module_id)
        return module

    def get_issues_map(self) -> dict:
        """
        Retorna un dict {module_id: [ProjectIssue, ...]} para todos los módulos.
        Una sola iteración sobre la colección de issues — evita N+1 queries.
        """
        issue_repo = ProjectIssueRepository(self.db)
        all_issues = issue_repo.get_all()
        issues_map: dict = {}
        for issue in all_issues:
            for mid in (issue.module_ids or []):
                issues_map.setdefault(mid, []).append(issue)
        return issues_map

    def create_or_update(self, module_data: dict) -> ProjectModule:
        module_id = module_data.get("id")
        payload = {k: v for k, v in module_data.items() if k != "id"}
        if payload.get("sync_date") and isinstance(payload["sync_date"], datetime):
            payload["sync_date"] = payload["sync_date"].isoformat()
        self.col.document(module_id).set(payload, merge=True)
        return ProjectModule.from_firestore(module_id, payload)

    def delete_before(self, timestamp: datetime):
        docs = self.col.where("sync_date", "<", timestamp.isoformat()).stream()
        for doc in docs:
            doc.reference.delete()


# ─────────────────────────────────────────────
# Cycles
# ─────────────────────────────────────────────
class ProjectCycleRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_CYCLES)

    def get_all(self) -> List[ProjectCycle]:
        return [ProjectCycle.from_firestore(d.id, d.to_dict()) for d in self.col.stream()]

    def get_by_id(self, cycle_id: str) -> Optional[ProjectCycle]:
        doc = self.col.document(cycle_id).get()
        return ProjectCycle.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def create_or_update(self, cycle_data: dict) -> ProjectCycle:
        cycle_id = cycle_data.get("id")
        payload = {k: v for k, v in cycle_data.items() if k != "id"}
        for field in ("start_date", "end_date"):
            if payload.get(field) and isinstance(payload[field], datetime):
                payload[field] = payload[field].isoformat()
        self.col.document(cycle_id).set(payload, merge=True)
        return ProjectCycle.from_firestore(cycle_id, payload)


# ─────────────────────────────────────────────
# Workspaces
# ─────────────────────────────────────────────
class ProjectWorkspaceRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_WORKSPACES)

    def create_or_update(self, ws_data: dict) -> ProjectWorkspace:
        ws_id = ws_data.get("id")
        payload = {k: v for k, v in ws_data.items() if k != "id"}
        self.col.document(ws_id).set(payload, merge=True)
        return ProjectWorkspace.from_firestore(ws_id, payload)


# ─────────────────────────────────────────────
# Projects
# ─────────────────────────────────────────────
class ProjectRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_PROJECTS)

    def create_or_update(self, proj_data: dict) -> Project:
        proj_id = proj_data.get("id")
        payload = {k: v for k, v in proj_data.items() if k != "id"}
        self.col.document(proj_id).set(payload, merge=True)
        return Project.from_firestore(proj_id, payload)


# ─────────────────────────────────────────────
# SystemConfig
# ─────────────────────────────────────────────
class SystemConfigRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_CONFIG)

    def get_all(self) -> List[SystemConfig]:
        return [SystemConfig.from_firestore(d.id, d.to_dict()) for d in self.col.stream()]

    def get_by_key(self, key: str) -> Optional[SystemConfig]:
        doc = self.col.document(key).get()
        return SystemConfig.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def set_config(self, key: str, value: str, description: Optional[str] = None) -> SystemConfig:
        payload = {
            "value": value,
            "updated_at": datetime.utcnow().isoformat(),
        }
        if description is not None:
            payload["description"] = description
        self.col.document(key).set(payload, merge=True)
        return SystemConfig(key=key, value=value, description=description)

    def get_value(self, key: str, default: Optional[str] = None) -> Optional[str]:
        cfg = self.get_by_key(key)
        return cfg.value if cfg else default


# ─────────────────────────────────────────────
# Users
# ─────────────────────────────────────────────
class UserRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_USERS)

    def get_by_email(self, email: str) -> Optional[User]:
        docs = self.col.where("email", "==", email).limit(1).stream()
        for doc in docs:
            return User.from_firestore(doc.id, doc.to_dict())
        return None

    def get_by_id(self, user_id: str) -> Optional[User]:
        doc = self.col.document(str(user_id)).get()
        return User.from_firestore(doc.id, doc.to_dict()) if doc.exists else None

    def create_or_update(self, user: User) -> User:
        self.col.document(user.id).set(user.to_firestore(), merge=True)
        return user


# ─────────────────────────────────────────────
# AchievementsLog
# ─────────────────────────────────────────────
COL_ACHIEVEMENTS = "achievements_log"

class AchievementsLogRepository:
    def __init__(self, db: Client):
        self.db = db
        self.col = db.collection(COL_ACHIEVEMENTS)

    def save_snapshot(self, snapshot: dict) -> str:
        """Guarda un snapshot de logros. Usa el timestamp como ID de documento."""
        doc_id = snapshot.get("timestamp", datetime.utcnow().isoformat()).replace(":", "-")
        self.col.document(doc_id).set(snapshot)
        return doc_id

    def get_latest(self, limit: int = 10) -> List[dict]:
        """Retorna los últimos N snapshots ordenados por timestamp descendente."""
        docs = (
            self.col
            .order_by("timestamp", direction="DESCENDING")
            .limit(limit)
            .stream()
        )
        return [{"id": d.id, **d.to_dict()} for d in docs]

    def get_all(self) -> List[dict]:
        docs = self.col.order_by("timestamp", direction="ASCENDING").stream()
        return [{"id": d.id, **d.to_dict()} for d in docs]

    def save_narrative(self, narrative: dict):
        """Guarda la narrativa generada para reutilizarla sin re-llamar Claude."""
        self.db.collection("config").document("LAST_NARRATIVE").set({
            "value": narrative,
            "updated_at": datetime.utcnow().isoformat(),
        })

    def get_cached_narrative(self) -> Optional[dict]:
        doc = self.db.collection("config").document("LAST_NARRATIVE").get()
        if doc.exists:
            return doc.to_dict().get("value")
        return None
