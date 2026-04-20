from typing import List, Dict, Any, Optional
from datetime import datetime

def calculate_state_distribution(issues: List[Dict[str, Any]]) -> Dict[str, int]:
    """Calcula la distribución de tareas por estado (Pura)."""
    dist = {}
    for issue in issues:
        state_name = issue.get("state_name", "Unknown")
        dist[state_name] = dist.get(state_name, 0) + 1
    return dist

def calculate_priority_distribution(issues: List[Dict[str, Any]]) -> Dict[str, int]:
    """Calcula la distribución de tareas por prioridad (Pura)."""
    dist = {}
    for issue in issues:
        priority = issue.get("priority") or "No Priority"
        dist[priority] = dist.get(priority, 0) + 1
    return dist

def calculate_module_metrics(issues: List[Dict[str, Any]], modules: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Calcula el progreso y métricas por cada módulo legal (Pura).
    Cada issue puede tener una lista de nombres de módulos en 'module_names'.
    """
    module_stats = {m["name"]: {"total": 0, "completed": 0, "id": m["id"]} for m in modules}
    
    # Agregar "General" por defecto si no existe
    if "General" not in module_stats:
        module_stats["General"] = {"total": 0, "completed": 0, "id": "general"}

    for issue in issues:
        issue_modules = issue.get("module_names", ["General"])
        if not issue_modules:
            issue_modules = ["General"]
            
        is_completed = issue.get("is_completed", False)
        
        for mod_name in issue_modules:
            if mod_name not in module_stats:
                # Si el módulo no está en la lista oficial, lo ignoramos o lo sumamos a General
                mod_name = "General"
            
            module_stats[mod_name]["total"] += 1
            if is_completed:
                module_stats[mod_name]["completed"] += 1

    result = []
    for name, stats in module_stats.items():
        if stats["total"] == 0 and name == "General":
            continue
            
        progress = round((stats["completed"] / stats["total"] * 100), 1) if stats["total"] > 0 else 0
        result.append({
            "id": stats["id"],
            "name": name,
            "totalIssues": stats["total"],
            "completedIssues": stats["completed"],
            "progressPercentage": progress
        })
    
    # Ordenar: General siempre al final, los demás por nombre
    result.sort(key=lambda x: (x["name"] == "General", x["name"]))
    return result

def summarize_project(issues: List[Dict[str, Any]], modules: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compendio global de analíticas del proyecto (Pura)."""
    total = len(issues)
    completed = sum(1 for i in issues if i.get("is_completed", False))
    
    return {
        "totalIssues": total,
        "totalModules": len(modules),
        "progressPercentage": round((completed / total * 100), 1) if total > 0 else 0,
        "stateDistribution": calculate_state_distribution(issues),
        "priorityDistribution": calculate_priority_distribution(issues),
        "moduleStats": calculate_module_metrics(issues, modules)
    }
