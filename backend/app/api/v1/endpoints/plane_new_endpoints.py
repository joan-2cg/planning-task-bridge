# [DEPRECATED] Este archivo ha sido ELIMINADO en Fase 1 de refactorización
# Todos los endpoints están implementados en: plane.py
# DO NOT USE THIS FILE - It will be deleted during cleanup

from .plane import *

@router.get("/modules/{module_id}/stats")
async def get_module_stats(
    module_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Obtener estadísticas de un módulo específico"""
    try:
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        # Obtener módulo
        module = module_repo.get_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Módulo no encontrado")
        
        # Obtener tareas del módulo
        try:
            tasks = list(module.issues) if hasattr(module, 'issues') and module.issues else []
        except Exception as e:
            logger.warning(f"⚠️ Error obteniendo tareas del módulo {module_id}: {e}")
            tasks = []
        
        # Calcular estadísticas
        state_list = state_repo.get_all()
        state_map = {s.id: s for s in state_list} if state_list else {}
        
        total = len(tasks)
        completed = sum(1 for t in tasks 
                       if hasattr(t, 'state_id') and t.state_id in state_map 
                       and hasattr(state_map[t.state_id], 'group') 
                       and state_map[t.state_id].group == 'completed')
        
        in_progress = sum(1 for t in tasks 
                         if hasattr(t, 'state_id') and t.state_id in state_map 
                         and hasattr(state_map[t.state_id], 'group') 
                         and state_map[t.state_id].group == 'started')
        
        pending = total - completed - in_progress
        
        return {
            "status": "success",
            "module_id": module_id,
            "module_name": module.name,
            "stats": {
                "total_tasks": total,
                "completed": completed,
                "in_progress": in_progress,
                "pending": pending,
                "completion_percentage": (completed / total * 100) if total > 0 else 0
            }
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error obteniendo stats de {module_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/modules/{module_id}/issues")
async def get_module_issues(
    module_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Obtener todas las tareas de un módulo"""
    try:
        module_repo = ProjectModuleRepository(db)
        state_repo = ProjectStateRepository(db)
        
        # Obtener módulo
        module = module_repo.get_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Módulo no encontrado")
        
        # Obtener tareas
        try:
            tasks = list(module.issues) if hasattr(module, 'issues') and module.issues else []
        except Exception as e:
            logger.warning(f"⚠️ Error obteniendo tareas de {module_id}: {e}")
            tasks = []
        
        # Mapear estados
        state_list = state_repo.get_all()
        state_map = {s.id: s for s in state_list} if state_list else {}
        
        # Transformar tareas
        issues_data = []
        for task in tasks:
            try:
                state_obj = state_map.get(getattr(task, 'state_id', None))
                
                issue_data = {
                    "id": getattr(task, 'id', 'unknown'),
                    "sequence_id": getattr(task, 'sequence_id', None),
                    "name": getattr(task, 'name', 'Unnamed'),
                    "priority": getattr(task, 'priority', None),
                    "state": state_obj.name if state_obj else "Unknown",
                    "state_id": getattr(task, 'state_id', None),
                    "labels": getattr(task, 'labels', None) or [],
                    "assignees": getattr(task, 'assignees', None) or [],
                    "start_date": task.start_date.isoformat() if hasattr(task, 'start_date') and task.start_date else None,
                    "due_date": task.due_date.isoformat() if hasattr(task, 'due_date') and task.due_date else None,
                    "updated_at": task.updated_at_plane.isoformat() if hasattr(task, 'updated_at_plane') and task.updated_at_plane else None
                }
                issues_data.append(issue_data)
            except Exception as e:
                logger.warning(f"⚠️ Error transformando tarea: {e}")
        
        return {
            "status": "success",
            "module_id": module_id,
            "module_name": module.name,
            "total_issues": len(issues_data),
            "issues": issues_data
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error obteniendo issues de {module_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
