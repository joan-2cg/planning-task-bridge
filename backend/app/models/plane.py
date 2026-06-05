from typing import Optional, List, Any
from datetime import datetime
from pydantic import BaseModel, Field


class ProjectWorkspace(BaseModel):
    id: str
    workspace_id_plane: str
    workspace_name: str

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "ProjectWorkspace":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        return self.model_dump(exclude={"id"})


class Project(BaseModel):
    id: str
    project_id_plane: str
    project_name: str
    project_identifier: Optional[str] = None
    project_description: Optional[str] = None

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "Project":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        return self.model_dump(exclude={"id"})


class ProjectState(BaseModel):
    id: str
    name: str
    group: str
    color: Optional[str] = None

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "ProjectState":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        return self.model_dump(exclude={"id"})


class ProjectModule(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    status: Optional[str] = None
    color: Optional[str] = None
    sync_date: Optional[datetime] = None

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "ProjectModule":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        d = self.model_dump(exclude={"id"})
        if d.get("sync_date") and isinstance(d["sync_date"], datetime):
            d["sync_date"] = d["sync_date"].isoformat()
        return d


class ProjectCycle(BaseModel):
    id: str
    cycle_id_plane: str
    cycle_name: str
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "ProjectCycle":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        d = self.model_dump(exclude={"id"})
        for field in ("start_date", "end_date"):
            if d.get(field) and isinstance(d[field], datetime):
                d[field] = d[field].isoformat()
        return d


class ProjectIssue(BaseModel):
    id: str
    sequence_id: Optional[int] = None
    project_identifier: Optional[str] = None
    name: str
    priority: Optional[str] = None
    state_id: Optional[str] = None
    parent_id: Optional[str] = None
    assignees: Optional[List[Any]] = None
    labels: Optional[List[Any]] = None
    start_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    cycle_id: Optional[str] = None
    cycle_name: Optional[str] = None
    # Reemplaza la tabla de asociacion issue_module — array de IDs de módulo
    module_ids: List[str] = Field(default_factory=list)
    created_at_plane: Optional[datetime] = None
    updated_at_plane: Optional[datetime] = None
    completed_at_plane: Optional[datetime] = None
    last_sync: Optional[datetime] = None

    # Propiedades de compatibilidad con el código de endpoints existente
    @property
    def state(self):
        return self.state_id

    @property
    def modules_rel(self):
        return self.module_ids

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "ProjectIssue":
        return cls(id=doc_id, **{k: v for k, v in data.items() if k != "id"})

    def to_firestore(self) -> dict:
        d = self.model_dump(exclude={"id"})
        for field in ("start_date", "due_date", "created_at_plane", "updated_at_plane",
                      "completed_at_plane", "last_sync"):
            if d.get(field) and isinstance(d[field], datetime):
                d[field] = d[field].isoformat()
        return d


class SystemConfig(BaseModel):
    key: str
    value: str
    description: Optional[str] = None
    updated_at: Optional[datetime] = None

    @classmethod
    def from_firestore(cls, doc_id: str, data: dict) -> "SystemConfig":
        return cls(key=doc_id, **{k: v for k, v in data.items() if k not in ("key",)})

    def to_firestore(self) -> dict:
        return {
            "value": self.value,
            "description": self.description,
            "updated_at": datetime.utcnow().isoformat(),
        }
