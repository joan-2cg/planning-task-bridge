import asyncio
import os
import sys
import json

sys.path.append('/app')

async def final_verification():
    from app.services.sync_service import SyncService
    from app.services.plane_service import PlaneService
    from app.db.session import SessionLocal
    from sqlalchemy import text
    
    db = SessionLocal()
    sync_service = SyncService(db)
    plane_service = PlaneService(db)
    
    print("--- STEP 1: FORCING SYNC & CLEANUP ---")
    await sync_service.sync_project_data()
    
    print("\n--- STEP 2: VERIFYING ACTIVE MODULE COUNT ---")
    stats = await plane_service.get_project_analytics()
    print(f"Total Modules (stats.totalModules): {stats.totalModules}")
    
    print("\n--- STEP 3: VERIFYING RECENT ACTIVITY MODULES ---")
    recent = await plane_service.get_recent_issues(limit=5)
    for i in recent:
        print(f"Issue: {i['name']} -> Modules: {i['modules']}")

    if stats.totalModules <= 5:
        print("\n✅ SUCCESS: Module count is within limits.")
    else:
        print("\n❌ FAILURE: Still showing too many modules.")

if __name__ == "__main__":
    asyncio.run(final_verification())
