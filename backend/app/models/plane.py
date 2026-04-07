from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, JSON, Float, Table, func
from sqlalchemy.orm import relationship
from app.db.session import Base

# Many-to-Many Association Table for Issues and Modules
issue_module_association = Table(
    'issue_module_association',
    Base.metadata,
    Column('issue_id', String, ForeignKey('project_issues.id', ondelete='CASCADE'), primary_key=True),
    Column('module_id', String, ForeignKey('project_modules.id', ondelete='CASCADE'), primary_key=True)
)

class ProjectWorkspace(Base):
    __tablename__ = "project_workspaces"
    id = Column(String, primary_key=True, index=True)
    workspace_id_plane = Column(String, unique=True, index=True)
    workspace_name = Column(String, nullable=False)

class Project(Base):
    __tablename__ = "projects"
    id = Column(String, primary_key=True, index=True)
    project_id_plane = Column(String, unique=True, index=True)
    project_name = Column(String, nullable=False)
    project_identifier = Column(String, nullable=True)
    project_description = Column(String, nullable=True)

class ProjectState(Base):
    __tablename__ = "project_states"
    id = Column(String, primary_key=True, index=True) # ID de Plane
    name = Column(String, nullable=False)
    group = Column(String, nullable=False) # backlog, started, completed, etc.
    color = Column(String, nullable=True)
    issues = relationship("ProjectIssue", back_populates="state")

class ProjectModule(Base):
    __tablename__ = "project_modules"
    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(String, nullable=True)
    status = Column(String, nullable=True)
    color = Column(String, nullable=True)
    sync_date = Column(DateTime, server_default=func.now())
    
    issues = relationship(
        "ProjectIssue",
        secondary=issue_module_association,
        back_populates="modules_rel"
    )

class ProjectCycle(Base):
    __tablename__ = "project_cycles"
    id = Column(String, primary_key=True, index=True)
    cycle_id_plane = Column(String, unique=True, index=True)
    cycle_name = Column(String, nullable=False)
    start_date = Column(DateTime, nullable=True)
    end_date = Column(DateTime, nullable=True)
    issues = relationship("ProjectIssue", back_populates="cycle")

class ProjectIssue(Base):
    __tablename__ = "project_issues"

    id = Column(String, primary_key=True, index=True) # ID de Plane
    sequence_id = Column(Integer, index=True)
    project_identifier = Column(String, nullable=True) # H2026, etc
    name = Column(String, nullable=False)
    priority = Column(String, nullable=True)
    state_id = Column(String, ForeignKey("project_states.id"))
    parent_id = Column(String, nullable=True, index=True)
    
    assignees = Column(JSON, nullable=True)
    labels = Column(JSON, nullable=True)
    
    start_date = Column(DateTime, nullable=True)
    due_date = Column(DateTime, nullable=True)
    
    cycle_id = Column(String, ForeignKey("project_cycles.id"), nullable=True)
    cycle_name = Column(String, nullable=True)
    modules = Column(JSON, nullable=True)
    
    created_at_plane = Column(DateTime)
    updated_at_plane = Column(DateTime)
    completed_at_plane = Column(DateTime, nullable=True)
    last_sync = Column(DateTime, server_default=func.now(), onupdate=func.now())

    state = relationship("ProjectState", back_populates="issues")
    cycle = relationship("ProjectCycle", back_populates="issues")
    modules_rel = relationship(
        "ProjectModule",
        secondary=issue_module_association,
        back_populates="issues"
    )

class SystemConfig(Base):
    __tablename__ = "system_configs"
    key = Column(String, primary_key=True, index=True)
    value = Column(String, nullable=False)
    description = Column(String, nullable=True)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


