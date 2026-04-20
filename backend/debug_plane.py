import asyncio
import os
import sys
import json

# Add current directory to path so we can import app
sys.path.append('/app')

async def debug_plane_data():
    from app.services.plane_client import plane_client
    
    print("--- FETCHING MODULES ---")
    modules = await plane_client._fetch_all_pages("modules")
    print(f"Total modules fetched: {len(modules)}")
    for m in modules:
        print(f"ID: {m.get('id')}, Name: {m.get('name')}, Status: {m.get('status')}")
        
    print("\n--- FETCHING SAMPLE ISSUES (First 3) ---")
    issues = await plane_client._fetch_all_pages("issues")
    for i in issues[:3]:
        print(f"\nIssue: {i.get('name')} (ID: {i.get('id')})")
        print(f"  module_ids: {i.get('module_ids')}")
        print(f"  modules: {i.get('modules')}")
        print(f"  issue_module: {i.get('issue_module')}")
        print(f"  labels: {[l.get('name') for l in i.get('label_details', [])]}")

if __name__ == "__main__":
    asyncio.run(debug_plane_data())
