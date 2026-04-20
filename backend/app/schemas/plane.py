from pydantic import BaseModel, Field
from typing import List, Optional, Any, Dict
from datetime import datetime

class PlaneState(BaseModel):
    id: str
    name: str
    group: str
    color: Optional[str] = None

class PlaneLabel(BaseModel):
    id: str
    name: str
    color: Optional[str] = None

class PlaneModule(BaseModel):
    id: str
    name: str
    description: Optional[str] = ""
    status: Optional[str] = None

class PlaneAssignee(BaseModel):
    id: str
    first_name: str
    last_name: str
    display_name: str
    avatar: Optional[str] = None

class PlaneIssue(BaseModel):
    id: str
    sequence_id: int
    name: str
    description_html: Optional[str] = None
    priority: Optional[str] = None
    state: Optional[Any] = None
    state_id: Optional[str] = None
    parent: Optional[Any] = None
    assignee_details: List[PlaneAssignee] = []
    label_details: List[PlaneLabel] = []
    labels: List[str] = [] # Captura los IDs originales de Plane
    # Flexibilidad total para módulos
    module_ids: Optional[List[Any]] = [] 
    module_details: Optional[List[Any]] = []
    issue_module: Optional[List[Any]] = [] # Algunos endpoints usan esta clave
    project_detail: Optional[Any] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ModuleStat(BaseModel):
    name: str
    totalIssues: int
    completedIssues: int
    progressPercentage: float

class KanbanIssue(BaseModel):
    id: str
    sequenceId: Optional[int] = None
    displayId: Optional[str] = None
    name: str
    priority: Optional[str] = None
    state: str
    statusGroup: str
    assignees: List[str] = []
    labels: List[Dict[str, str]] = []
    updatedAt: Optional[datetime] = None

class KanbanBoard(BaseModel):
    module_name: str
    backlog: List[KanbanIssue] = []
    blocked: List[KanbanIssue] = []
    planned: List[KanbanIssue] = []
    inProgress: List[KanbanIssue] = []
    inReview: List[KanbanIssue] = []
    certified: List[KanbanIssue] = []
    cancelled: List[KanbanIssue] = []

class PlaneProjectStats(BaseModel):
    totalIssues: int
    totalModules: int = 0
    stateDistribution: dict
    priorityDistribution: dict
    typeDistribution: dict = {}
    progressPercentage: float
    moduleStats: List[ModuleStat] = []

class SystemConfigSchema(BaseModel):
    key: str
    value: str
    description: Optional[str] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class PlaneConfigUpdate(BaseModel):
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    workspace_slug: Optional[str] = None
    project_id: Optional[str] = None

