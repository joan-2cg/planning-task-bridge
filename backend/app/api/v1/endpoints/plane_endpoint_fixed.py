# [DEPRECATED] Este archivo ha sido ELIMINADO en Fase 1 de refactorización
# Endpoint robusto ya está implementado en: plane.py
# DO NOT USE THIS FILE - It will be deleted during cleanup

from .plane import *

@router.get("/tasks-by-module")
async def get_tasks_by_module(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retorna tareas organizadas por módulo con manejo robusto de errores"""
    
    try:
        logger.info("🚀 GET /tasks-by-module iniciado")
        
        # 1. Obtener repositorios
        try:
            module_repo = ProjectModuleRepository(db)
            issue_repo = ProjectIssueRepository(db)
            state_repo = ProjectStateRepository(db)
            logger.debug("✅ Repositorios inicializados")
        except Exception as e:
            logger.error(f"❌ Error inicializando repos: {e}")
            raise HTTPException(status_code=500, detail=f"Error BD: {str(e)}")
        
        # 2. Obtener datos base
        try:
            modules = module_repo.get_all()
            logger.debug(f"📚 Módulos en BD: {len(modules) if modules else 0}")
            
            if not modules:
                logger.warning("⚠️ Sin módulos, intentando sync...")
                try:
                    sync_service = SyncService(db)
                    await sync_service.sync_project_data()
                    modules = module_repo.get_all()
                except Exception as sync_err:
                    logger.error(f"❌ Sync fallido: {sync_err}")
                    modules = []
            
            if not modules:
                logger.info("📭 Retornando lista vacía (sin módulos)")
                return {
                    "status": "success",
                    "modules": [],
                    "total_tasks": 0,
                    "total_modules": 0,
                    "last_sync": datetime.utcnow().isoformat()
                }
            
            # Obtener state_map
            states = state_repo.get_all()
            state_map = {s.id: s for s in states} if states else {}
            logger.debug(f"🔄 Estados en map: {len(state_map)}")
            
        except Exception as e:
            logger.error(f"❌ Error obteniendo datos base: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=f"Error BD: {str(e)}")
        
        # 3. Procesar módulos
        result_modules = []
        total_tasks = 0
        
        for idx, module in enumerate(modules):
            try:
                logger.debug(f"  [{idx+1}/{len(modules)}] Procesando módulo: {module.id}")
                
                # Obtener tareas - con manejo de errores
                try:
                    tasks = module.issues if hasattr(module, 'issues') else []
                    if tasks is None:
                        tasks = []
                    logger.debug(f"    ✅ Tareas obtenidas: {len(tasks)}")
                except Exception as task_err:
                    logger.error(f"    ❌ Error obteniendo tareas: {task_err}")
                    tasks = []
                
                # Calcular completadas
                completed = 0
                for task in tasks:
                    try:
                        if hasattr(task, 'state_id') and task.state_id:
                            state = state_map.get(task.state_id)
                            if state and hasattr(state, 'group') and state.group == 'completed':
                                completed += 1
                    except:
                        pass
                
                # Mapear tareas
                tasks_data = []
                for task in tasks:
                    try:
                        # Obtener state
                        state_obj = None
                        if hasattr(task, 'state_id') and task.state_id:
                            state_obj = state_map.get(task.state_id)
                        
                        # Obtener cycle (con fallback)
                        cycle_name = None
                        cycle_id = None
                        try:
                            if hasattr(task, 'cycle_name'):
                                cycle_name = task.cycle_name
                            if hasattr(task, 'cycle_id'):
                                cycle_id = task.cycle_id
                        except:
                            pass
                        
                        # Obtener dates (con fallback)
                        start_date_str = None
                        due_date_str = None
                        try:
                            if hasattr(task, 'start_date') and task.start_date:
                                start_date_str = task.start_date.isoformat()
                            if hasattr(task, 'due_date') and task.due_date:
                                due_date_str = task.due_date.isoformat()
                        except:
                            pass
                        
                        # Obtener timestamps (con fallback)
                        updated_at_str = None
                        try:
                            if hasattr(task, 'updated_at_plane') and task.updated_at_plane:
                                updated_at_str = task.updated_at_plane.isoformat()
                        except:
                            pass
                        
                        # Construir task_data con valores seguros
                        task_data = {
                            "id": getattr(task, 'id', 'unknown'),
                            "sequence_id": getattr(task, 'sequence_id', None),
                            "name": getattr(task, 'name', 'Unknown'),
                            "priority": getattr(task, 'priority', None),
                            "cycle": cycle_name,
                            "cycle_id": cycle_id,
                            "labels": getattr(task, 'labels', None) or [],
                            "start_date": start_date_str,
                            "due_date": due_date_str,
                            "state": state_obj.name if state_obj else "Unknown",
                            "state_id": getattr(task, 'state_id', None),
                            "assignees": getattr(task, 'assignees', None) or [],
                            "updated_at": updated_at_str
                        }
                        tasks_data.append(task_data)
                    except Exception as task_map_err:
                        logger.warning(f"    ⚠️ Error mapeando tarea: {task_map_err}")
                        tasks_data.append({
                            "id": "error",
                            "name": f"Error: {str(task_map_err)[:50]}",
                            "error": True
                        })
                
                total_tasks += len(tasks)
                
                # Construir resultado de módulo
                module_result = {
                    "id": module.id,
                    "name": module.name,
                    "description": getattr(module, 'description', None) or "",
                    "total_tasks": len(tasks),
                    "completed_tasks": completed,
                    "progress_percentage": (completed / len(tasks) * 100) if len(tasks) > 0 else 0,
                    "tasks": tasks_data
                }
                result_modules.append(module_result)
                logger.debug(f"    ✅ Módulo procesado: {len(tasks)} tareas")
                
            except Exception as module_err:
                logger.error(f"  ❌ Error procesando módulo {getattr(module, 'id', '?')}: {module_err}", exc_info=True)
                # Incluir módulo con error pero continuar
                result_modules.append({
                    "id": getattr(module, 'id', 'unknown'),
                    "name": getattr(module, 'name', 'Unknown'),
                    "description": "",
                    "total_tasks": 0,
                    "completed_tasks": 0,
                    "progress_percentage": 0,
                    "tasks": [],
                    "error": str(module_err)
                })
        
        logger.info(f"✅ GET /tasks-by-module completado: {len(result_modules)} módulos, {total_tasks} tareas")
        
        return {
            "status": "success",
            "modules": result_modules,
            "total_tasks": total_tasks,
            "total_modules": len(result_modules),
            "last_sync": datetime.utcnow().isoformat()
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Error en GET /tasks-by-module: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")
