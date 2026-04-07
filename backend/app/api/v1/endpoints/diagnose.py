"""
Endpoint de Diagnóstico para verificar estado del sistema
Ubicación: backend/app/api/v1/endpoints/diagnose.py
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import inspect as sa_inspect
from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.repositories.plane import (
    ProjectModuleRepository, 
    ProjectIssueRepository, 
    ProjectStateRepository
)
from datetime import datetime
import logging

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/diagnose")
async def diagnose(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Endpoint de diagnóstico completo del sistema
    
    Verifica:
    - Schema de BD (tablas y columnas)
    - Datos en BD (módulos, tareas, estados)
    - Conectividad a Plane API
    - Estado de sincronización
    - Recomendaciones de acciones
    """
    try:
        logger.info("🔍 [DIAGNOSE] Iniciando diagnóstico completo...")
        
        start_time = datetime.utcnow()
        diagnostics = {}
        
        # 1. VERIFICAR SCHEMA DE BD
        logger.debug("  [1] Verificando schema...")
        try:
            from app.db.session import engine
            
            inspector = sa_inspect(engine)
            tables_info = {}
            
            required_tables = ['project_modules', 'project_issues', 'project_states', 'issue_module_association']
            required_columns = {
                'project_issues': ['cycle_id', 'cycle_name'],
                'project_modules': ['id', 'name'],
                'project_states': ['id', 'group']
            }
            
            for table_name in required_tables:
                try:
                    columns = [c['name'] for c in inspector.get_columns(table_name)]
                    
                    missing_cols = []
                    if table_name in required_columns:
                        missing_cols = [c for c in required_columns[table_name] if c not in columns]
                    
                    tables_info[table_name] = {
                        "exists": True,
                        "column_count": len(columns),
                        "has_required_columns": len(missing_cols) == 0,
                        "missing_columns": missing_cols
                    }
                except Exception as e:
                    tables_info[table_name] = {
                        "exists": False,
                        "error": str(e)
                    }
            
            all_tables_ok = all(t.get("exists") for t in tables_info.values())
            all_columns_ok = all(t.get("has_required_columns", True) for t in tables_info.values() if t.get("exists"))
            
            diagnostics["database_schema"] = {
                "status": "✅ OK" if (all_tables_ok and all_columns_ok) else "❌ INCOMPLETO",
                "tables": tables_info,
                "all_tables_present": all_tables_ok,
                "all_columns_present": all_columns_ok
            }
            
        except Exception as schema_err:
            logger.error(f"  ❌ Error verificando schema: {schema_err}")
            diagnostics["database_schema"] = {"status": "❌ ERROR", "error": str(schema_err)}
        
        # 2. VERIFICAR DATOS EN BD
        logger.debug("  [2] Contando datos...")
        try:
            module_repo = ProjectModuleRepository(db)
            issue_repo = ProjectIssueRepository(db)
            state_repo = ProjectStateRepository(db)
            
            modules = module_repo.get_all()
            issues = issue_repo.get_all()
            states = state_repo.get_all()
            
            modules_count = len(modules) if modules else 0
            issues_count = len(issues) if issues else 0
            states_count = len(states) if states else 0
            
            bd_has_data = (modules_count > 0 and issues_count > 0 and states_count > 0)
            
            diagnostics["database_data"] = {
                "status": "✅ COMPLETO" if bd_has_data else "❌ INCOMPLETO",
                "modules": modules_count,
                "issues": issues_count,
                "states": states_count,
                "has_required_data": bd_has_data
            }
            
        except Exception as data_err:
            logger.error(f"  ❌ Error contando datos: {data_err}")
            diagnostics["database_data"] = {"status": "❌ ERROR", "error": str(data_err)}
        
        # 3. VERIFICAR PLANE API
        logger.debug("  [3] Verificando Plane API...")
        try:
            from app.services.plane_client import plane_client
            
            plane_modules = await plane_client.fetch_modules()
            plane_issues = await plane_client.fetch_issues()
            plane_states = await plane_client.fetch_states()
            
            api_ok = all([plane_modules, plane_issues, plane_states])
            
            diagnostics["plane_api"] = {
                "status": "✅ RESPONDIENDO" if api_ok else "⚠️ RESPONDE PARCIALMENTE",
                "modules_available": len(plane_modules) if plane_modules else 0,
                "issues_available": len(plane_issues) if plane_issues else 0,
                "states_available": len(plane_states) if plane_states else 0,
                "fully_available": api_ok
            }
            
        except Exception as api_err:
            logger.warning(f"  ⚠️ Plane API error: {api_err}")
            diagnostics["plane_api"] = {
                "status": "❌ NO DISPONIBLE",
                "error": str(api_err),
                "fully_available": False
            }
        
        # 4. SINCRONIZACIÓN COMPARATIVA
        logger.debug("  [4] Evaluando sincronización...")
        sync_needed = False
        
        try:
            bd_mods = diagnostics.get("database_data", {}).get("modules", 0)
            api_mods = diagnostics.get("plane_api", {}).get("modules_available", 0)
            
            if api_mods > 0 and bd_mods < api_mods:
                sync_needed = True
            
            diagnostics["sync_status"] = {
                "synchronized": not sync_needed,
                "bd_modules": bd_mods,
                "api_modules": api_mods,
                "sync_needed": sync_needed
            }
        except Exception as sync_err:
            diagnostics["sync_status"] = {"error": str(sync_err)}
        
        # 5. RECOMENDACIONES
        logger.debug("  [5] Generando recomendaciones...")
        recommendations = []
        
        # Schema checks
        schema = diagnostics.get("database_schema", {})
        if not schema.get("all_tables_present"):
            recommendations.append({
                "severity": "🔴 CRÍTICO",
                "issue": "Tablas faltantes en BD",
                "action": "Ejecutar migraciones"
            })
        elif not schema.get("all_columns_present"):
            recommendations.append({
                "severity": "🔴 CRÍTICO",
                "issue": "Columnas faltantes (cycle_id, cycle_name)",
                "action": "python migration_add_cycle_columns.py"
            })
        
        # Data checks
        data = diagnostics.get("database_data", {})
        if not data.get("has_required_data"):
            if data.get("modules", 0) == 0:
                recommendations.append({
                    "severity": "🔴 CRÍTICO",
                    "issue": "Sin módulos en BD",
                    "action": "POST /sync"
                })
            if data.get("issues", 0) == 0:
                recommendations.append({
                    "severity": "🟡 IMPORTANTE",
                    "issue": "Sin tareas en BD",
                    "action": "POST /sync"
                })
        
        # API checks
        api = diagnostics.get("plane_api", {})
        if not api.get("fully_available"):
            recommendations.append({
                "severity": "🔴 CRÍTICO",
                "issue": "Plane API no disponible",
                "action": "Verificar token en .env"
            })
        
        # Sync checks
        sync = diagnostics.get("sync_status", {})
        if sync.get("sync_needed"):
            recommendations.append({
                "severity": "🟡 IMPORTANTE",
                "issue": f"BD desincronizada ({sync.get('bd_modules')}/{sync.get('api_modules')} módulos)",
                "action": "POST /sync"
            })
        
        if not recommendations:
            recommendations.append({
                "severity": "🟢 TODO OK",
                "issue": "Sistema completamente funcional",
                "action": "Continuar con operaciones"
            })
        
        diagnostics["recommendations"] = recommendations
        
        # 6. RESULTADO FINAL
        duration = (datetime.utcnow() - start_time).total_seconds()
        
        # Determinar estado general
        has_critical = any(r["severity"].startswith("🔴") for r in recommendations)
        has_important = any(r["severity"].startswith("🟡") for r in recommendations)
        
        if has_critical:
            overall = "❌ CRÍTICO"
        elif has_important:
            overall = "⚠️ DEGRADADO"
        else:
            overall = "✅ OPERATIVO"
        
        result = {
            "status": "success",
            "timestamp": datetime.utcnow().isoformat(),
            "diagnostics": diagnostics,
            "summary": {
                "overall_status": overall,
                "duration_ms": round(duration * 1000, 2)
            }
        }
        
        logger.info(f"✅ [DIAGNOSE] Diagnóstico: {overall} en {duration:.2f}s")
        return result
        
    except Exception as e:
        logger.error(f"❌ [DIAGNOSE] Error: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error en diagnóstico: {str(e)}")
