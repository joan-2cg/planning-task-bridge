import asyncio
import os
import sys
import json

sys.path.append('/app')

async def verify_active_logic():
    from app.services.plane_client import plane_client
    from app.services.plane_service import PlaneService
    from app.db.session import SessionLocal
    
    db = SessionLocal()
    service = PlaneService(db)
    
    print("--- FETCHING DATA FOR ANALYTICS ---")
    issues = await plane_client.fetch_issues(force_fresh=True)
    modules = await plane_client.fetch_modules()
    
    print(f"Total Issues: {len(issues)}")
    print(f"Total Modules in Plane: {len(modules)}")
    
    # Mapear tareas a módulos (necesitamos esto para saber si un módulo tiene tareas)
    module_to_issues = {}
    for m in modules:
        print(f"Fetching module-issues for {m.name}...")
        results = await plane_client._fetch_all_pages(f"modules/{m.id}/module-issues")
        module_to_issues[m.name] = results
        print(f"  Tasks in {m.name}: {len(results)}")

    # Aplicar definición del usuario: "asignada tareas y tienen un porcentaje de progreso"
    # (El porcentaje se calcula, así que básicamente es "tiene tareas")
    active_count = 0
    for name, tasks in module_to_issues.items():
        if len(tasks) > 0:
            active_count += 1
            print(f"Module {name} is ACTIVE")
        else:
            print(f"Module {name} is INACTIVE")
            
    print(f"\nFinal Active Count: {active_count}")

if __name__ == "__main__":
    asyncio.run(verify_active_logic())
