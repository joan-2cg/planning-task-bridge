from typing import List, Optional
from sqlalchemy.orm import Session, joinedload
from app.models.plane import ProjectIssue, ProjectState, ProjectModule, ProjectCycle, ProjectWorkspace, Project, SystemConfig

class ProjectIssueRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[ProjectIssue]:
        return self.db.query(ProjectIssue).options(joinedload(ProjectIssue.modules_rel)).all()

    def get_by_id(self, issue_id: str) -> Optional[ProjectIssue]:
        return self.db.query(ProjectIssue).options(joinedload(ProjectIssue.modules_rel)).filter(ProjectIssue.id == issue_id).first()

    def get_recent(self, limit: int = 15) -> List[ProjectIssue]:
        return (self.db.query(ProjectIssue)
                .options(joinedload(ProjectIssue.modules_rel))
                .order_by(ProjectIssue.updated_at_plane.desc())
                .limit(limit)
                .all())

    def create_or_update(self, issue_data: dict) -> ProjectIssue:
        db_issue = self.get_by_id(issue_data['id'])
        # Remove keys that are not model columns to avoid errors
        safe_data = {k: v for k, v in issue_data.items() if hasattr(ProjectIssue, k)}
        if db_issue:
            for key, value in safe_data.items():
                setattr(db_issue, key, value)
        else:
            db_issue = ProjectIssue(**safe_data)
            self.db.add(db_issue)
        
        self.db.commit()
        self.db.refresh(db_issue)
        return db_issue

class ProjectStateRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[ProjectState]:
        return self.db.query(ProjectState).all()

    def get_by_id(self, state_id: str) -> Optional[ProjectState]:
        return self.db.query(ProjectState).filter(ProjectState.id == state_id).first()

    def create_or_update(self, state_data: dict) -> ProjectState:
        db_state = self.get_by_id(state_data['id'])
        safe_data = {k: v for k, v in state_data.items() if hasattr(ProjectState, k)}
        if db_state:
            for key, value in safe_data.items():
                setattr(db_state, key, value)
        else:
            db_state = ProjectState(**safe_data)
            self.db.add(db_state)
        
        self.db.commit()
        self.db.refresh(db_state)
        return db_state

class ProjectModuleRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def get_all(self) -> List[ProjectModule]:
        modules = self.db.query(ProjectModule).options(joinedload(ProjectModule.issues)).all()
        # Filtrado fuerte del módulo no deseado a nivel de base de datos
        return [m for m in modules if "fallos judiciales" not in (m.name or "").lower()]

    
    def get_by_id(self, module_id: str) -> Optional[ProjectModule]:
        return (self.db.query(ProjectModule)
             .options(joinedload(ProjectModule.issues))
             .filter(ProjectModule.id == module_id)
             .first())

    def get_with_issues(self, module_id: str) -> Optional[ProjectModule]:
        """Alias explícito para compatibilidad con endpoints existentes."""
        return self.get_by_id(module_id)
    
    def create_or_update(self, module_data: dict) -> ProjectModule:
        module_id = module_data.get('id')
        db_module = self.get_by_id(module_id) if module_id else None

        # Ensure we only use columns that exist on the model
        safe_data = {k: v for k, v in module_data.items() if hasattr(ProjectModule, k)}
        
        if db_module:
            for key, value in safe_data.items():
                if value is not None:
                    setattr(db_module, key, value)
        else:
            db_module = ProjectModule(**safe_data)
            self.db.add(db_module)
        
        self.db.commit()
        self.db.refresh(db_module)
        return db_module

class ProjectCycleRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def get_all(self) -> List[ProjectCycle]:
        return self.db.query(ProjectCycle).all()
        
    def get_by_id(self, cycle_id: str) -> Optional[ProjectCycle]:
        return self.db.query(ProjectCycle).filter(ProjectCycle.id == cycle_id).first()

    def create_or_update(self, cycle_data: dict) -> ProjectCycle:
        db_cycle = self.get_by_id(cycle_data['id'])
        safe_data = {k: v for k, v in cycle_data.items() if hasattr(ProjectCycle, k)}
        if db_cycle:
            for key, value in safe_data.items():
                setattr(db_cycle, key, value)
        else:
            db_cycle = ProjectCycle(**safe_data)
            self.db.add(db_cycle)
        self.db.commit()
        return db_cycle

class ProjectWorkspaceRepository:
    def __init__(self, db: Session):
        self.db = db

    def create_or_update(self, ws_data: dict) -> ProjectWorkspace:
        db_ws = self.db.query(ProjectWorkspace).filter(ProjectWorkspace.id == ws_data['id']).first()
        safe_data = {k: v for k, v in ws_data.items() if hasattr(ProjectWorkspace, k)}
        if db_ws:
            for key, value in safe_data.items():
                setattr(db_ws, key, value)
        else:
            db_ws = ProjectWorkspace(**safe_data)
            self.db.add(db_ws)
        self.db.commit()
        return db_ws

class ProjectRepository:
    def __init__(self, db: Session):
        self.db = db
    
    def create_or_update(self, proj_data: dict) -> Project:
        db_proj = self.db.query(Project).filter(Project.id == proj_data['id']).first()
        safe_data = {k: v for k, v in proj_data.items() if hasattr(Project, k)}
        if db_proj:
            for key, value in safe_data.items():
                setattr(db_proj, key, value)
        else:
            db_proj = Project(**safe_data)
            self.db.add(db_proj)
        self.db.commit()
        return db_proj

class SystemConfigRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[SystemConfig]:
        return self.db.query(SystemConfig).all()

    def get_by_key(self, key: str) -> Optional[SystemConfig]:
        return self.db.query(SystemConfig).filter(SystemConfig.key == key).first()

    def set_config(self, key: str, value: str, description: Optional[str] = None) -> SystemConfig:
        db_config = self.get_by_key(key)
        if db_config:
            db_config.value = value
            if description:
                db_config.description = description
        else:
            db_config = SystemConfig(key=key, value=value, description=description)
            self.db.add(db_config)
        
        self.db.commit()
        self.db.refresh(db_config)
        return db_config

    def get_value(self, key: str, default: Optional[str] = None) -> Optional[str]:
        config = self.get_by_key(key)
        return config.value if config else default

