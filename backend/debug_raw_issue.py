
import asyncio
import httpx
import os
import sys
import json

# Agregar el directorio /app al path
sys.path.append(os.path.join(os.getcwd(), "app"))
# También agregar el directorio raíz de backend
sys.path.append(os.getcwd())

from app.core.config import settings

async def debug_raw_issue():
    workspace = settings.PLANE_WORKSPACE_SLUG
    project_id = settings.PLANE_PROJECT_ID
    headers = {
        "x-api-key": settings.PLANE_API_KEY,
        "Content-Type": "application/json"
    }
    
    base = settings.PLANE_BASE_URL.rstrip('/')
    if '/api/v1' in base: base = base.split('/api/v1')[0]
    
    # Intentar obtener todas para buscar una con labels
    url = f"{base}/api/v1/workspaces/{workspace}/projects/{project_id}/issues/"
    
    async with httpx.AsyncClient(timeout=40.0, verify=False) as client:
        resp = await client.get(url, headers=headers)
        if resp.status_code == 200:
            data = resp.json()
            results = data.get('results', [])
            found = False
            for issue in results:
                if issue.get('labels'):
                    print("--- ISSUE WITH LABELS FOUND ---")
                    print(json.dumps(issue, indent=2))
                    found = True
                    break
            
            if not found:
                print("No issues with labels found in the first page.")
                if results:
                    print("Sample issue structure (no labels):")
                    print(json.dumps(results[0], indent=2))
        else:
            print(f"Error: {resp.status_code} - {resp.text}")

if __name__ == "__main__":
    asyncio.run(debug_raw_issue())
