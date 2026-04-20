import httpx
import json
import redis
import os
import logging
from typing import List, Optional, Any, Dict
from app.core.config import settings
from app.schemas.plane import PlaneIssue, PlaneState, PlaneModule

logger = logging.getLogger(__name__)

class PlaneClient:
    def __init__(self):
        self.workspace = settings.PLANE_WORKSPACE_SLUG
        self.project_id = settings.PLANE_PROJECT_ID
        self.headers = {
            "x-api-key": settings.PLANE_API_KEY,
            "Content-Type": "application/json"
        }
        
        base = settings.PLANE_BASE_URL.rstrip('/')
        if '/api/v1' in base: base = base.split('/api/v1')[0]
        self.base_url = base

    async def _fetch_all_pages(self, endpoint: str) -> List[Dict]:
        """
        MOTOR DE PAGINACIÓN: Navega por todas las páginas de la API de Plane 
        para asegurar que no se quede ningún módulo o tarea por fuera.
        """
        results = []
        # Limpiamos el project_id por si acaso viene con espacios
        pid = self.project_id.strip()
        ws = self.workspace.strip()
        
        url = f"{self.base_url}/api/v1/workspaces/{ws}/projects/{pid}/{endpoint.strip('/')}/"
        
        logger.debug(f"🔗 [FETCH] Starting pagination for {endpoint} at: {url}")
        
        async with httpx.AsyncClient(timeout=40.0, verify=False) as client:
            page_count = 0
            while url:
                page_count += 1
                try:
                    logger.info(f"📡 Indexando página: {url}")
                    resp = await client.get(url, headers=self.headers)
                    
                    if resp.status_code == 404 and "projects" in url:
                        # Auto-recuperación de ID de proyecto si es necesario
                        logger.warning(f"⚠️ [FETCH] 404 on projects endpoint, attempting ID resolution")
                        new_id = await self._resolve_id(client)
                        if new_id:
                            logger.info(f"✅ [FETCH] Resolved project ID: {pid} -> {new_id}")
                            self.project_id = new_id
                            url = url.replace(pid, new_id)
                            continue

                    if resp.status_code != 200:
                        logger.error(f"❌ Error en página {resp.status_code}: {resp.text[:200]}")
                        break
                    
                    data = resp.json()
                    # Plane devuelve los datos en 'results'
                    page_results = data.get('results', [])
                    logger.debug(f"📄 [FETCH] Page {page_count}: {len(page_results)} items from {endpoint}")
                    results.extend(page_results)
                    
                    # Siguiente página
                    url = data.get('next')
                    if url:
                        logger.debug(f"📄 [FETCH] Next page available: {url}")
                except Exception as e:
                    logger.error(f"🔥 Error de conexión en paginación: {e}", exc_info=True)
                    break
        
        logger.info(f"✅ [FETCH] Complete: {endpoint} - Total pages: {page_count}, Total items: {len(results)}")
        return results

    async def _resolve_id(self, client):
        try:
            url = f"{self.base_url}/api/v1/workspaces/{self.workspace}/projects/"
            resp = await client.get(url, headers=self.headers)
            if resp.status_code == 200:
                for p in resp.json().get('results', []):
                    if p.get('identifier') == self.project_id or p.get('name') == self.project_id:
                        return p.get('id')
        except: pass
        return None

    async def fetch_modules(self) -> List[PlaneModule]:
        """
        Obtiene la totalidad de módulos del proyecto sin importar cuántos sean.
        """
        logger.debug(f"🔍 [MODULES] Iniciando fetch desde: {self.workspace}/{self.project_id}")
        
        results = await self._fetch_all_pages("modules")
        logger.debug(f"📊 [MODULES] Raw response count: {len(results)}")
        
        if results:
            logger.debug(f"📋 [MODULES] Raw data sample: {results[:2] if len(results) > 0 else 'EMPTY'}")
        
        valid = []
        for m in results:
            if isinstance(m, dict) and m.get('id') and m.get('name'):
                valid.append(PlaneModule(id=m['id'], name=m['name']))
                logger.debug(f"✅ [MODULES] Added: {m['id']} -> {m['name']}")
            elif isinstance(m, dict):
                logger.warning(f"⚠️ [MODULES] Invalid module structure: {m}")
        
        logger.info(f"✨ Se han indexado {len(valid)} módulos legales del proyecto.")
        
        if len(valid) == 0:
            logger.warning(f"⚠️ [MODULES] ALERT: No modules found! Raw results: {results}")
        
        return valid

    async def fetch_issues(self, force_fresh: bool = False) -> List[PlaneIssue]:
        """
        Obtiene la totalidad de tareas con sus metadatos de módulo.
        """
        results = await self._fetch_all_pages("issues")
        valid_issues = []
        for i_dict in results:
            if not isinstance(i_dict, dict): continue
            
            # NORMALIZACIÓN DE MÓDULOS (Multi-vía)
            # Plane guarda la relación en 'module_ids', 'modules' o 'issue_module'
            m_ids = i_dict.get('module_ids') or i_dict.get('modules') or []
            
            # Si viene como lista de objetos (IssueModule join table)
            if i_dict.get('issue_module'):
                for im in i_dict['issue_module']:
                    m_id = im.get('module') if isinstance(im.get('module'), str) else im.get('module', {}).get('id')
                    if m_id and m_id not in m_ids: m_ids.append(m_id)

            i_dict['module_ids'] = m_ids if isinstance(m_ids, list) else [m_ids] if m_ids else []
            
            # Normalización de Estado
            st = i_dict.get('state')
            i_dict['state_id'] = st.get('id') if isinstance(st, dict) else st
            
            try:
                valid_issues.append(PlaneIssue(**i_dict))
            except Exception as e:
                # Si falla el mapeo estricto, intentamos rescatar lo básico
                logger.debug(f"Ajustando mapeo para issue {i_dict.get('id')}")
                continue
                
        return valid_issues

    async def fetch_labels(self) -> List[Dict]:
        """
        Obtiene todas las etiquetas del proyecto con nombre y color.
        Retorna raw dicts para máxima flexibilidad.
        """
        results = await self._fetch_all_pages("labels")
        valid = []
        for l in results:
            if isinstance(l, dict) and l.get('id'):
                valid.append({
                    "id": l["id"],
                    "name": l.get("name", ""),
                    "color": l.get("color", "#94a3b8")
                })
        logger.info(f"🏷️ [LABELS] Indexadas {len(valid)} etiquetas del proyecto")
        return valid

    async def fetch_states(self) -> List[PlaneState]:
        results = await self._fetch_all_pages("states")
        return [PlaneState(**s) for s in results if isinstance(s, dict)]

    async def fetch_latest_update(self) -> Optional[str]:
        """
        Método ultra-ligero para obtener la fecha de actualización más reciente
        revisando sólo la primera página de issues.
        """
        pid = self.project_id.strip()
        ws = self.workspace.strip()
        url = f"{self.base_url}/api/v1/workspaces/{ws}/projects/{pid}/issues/"
        
        try:
            async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
                resp = await client.get(url, headers=self.headers)
                if resp.status_code == 200:
                    data = resp.json()
                    results = data.get('results', [])
                    if results:
                        # Buscar la fecha de actualización mayor en esta página
                        latest = None
                        from datetime import datetime, timezone
                        for issue in results:
                            updated_at = issue.get('updated_at')
                            if updated_at:
                                try:
                                    dt = datetime.fromisoformat(updated_at.replace("Z", "+00:00"))
                                    if not latest or dt > latest:
                                        latest = dt
                                except Exception:
                                    pass
                        return latest.isoformat() if latest else None
        except Exception as e:
            logger.warning(f"Error en fetch_latest_update: {e}")
        return None

plane_client = PlaneClient()
