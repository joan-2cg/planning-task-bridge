import httpx
import logging
from typing import List, Optional, Any, Dict
from app.core.config import settings
from app.schemas.plane import PlaneIssue, PlaneState, PlaneModule

logger = logging.getLogger(__name__)

# Formatos de auth que Plane ha usado según versión
_AUTH_FORMATS = [
    lambda k: {"x-api-key": k},           # v0.20 y anteriores
    lambda k: {"Authorization": f"Bearer {k}"},  # v0.22+
    lambda k: {"X-Api-Key": k},            # algunas builds self-hosted
]


class PlaneClient:
    def __init__(self):
        self.workspace = settings.PLANE_WORKSPACE_SLUG.strip()
        self.project_id = settings.PLANE_PROJECT_ID.strip()
        self._api_key = settings.PLANE_API_KEY
        base = settings.PLANE_BASE_URL.rstrip('/')
        if '/api/v1' in base:
            base = base.split('/api/v1')[0]
        self.base_url = base
        self._working_auth: Optional[Dict] = None  # se descubre en el primer request
        self.headers = {"Content-Type": "application/json"}

    # ── Config dinámica ────────────────────────────────────────────────────
    def reconfigure(self, base_url: str, api_key: str, workspace_slug: str, project_id: str):
        if not all([base_url, api_key, workspace_slug, project_id]):
            logger.warning("⚠️ [CLIENT] reconfigure llamado con valores incompletos, ignorando.")
            return
        self.workspace = workspace_slug.strip()
        self.project_id = project_id.strip()
        self._api_key = api_key.strip()
        base = base_url.rstrip('/')
        if '/api/v1' in base:
            base = base.split('/api/v1')[0]
        self.base_url = base
        self._working_auth = None  # forzar re-detección con la nueva key

    # ── Auto-detección del header de auth que acepta este Plane ───────────
    async def _detect_auth(self, client: httpx.AsyncClient) -> Optional[Dict]:
        """Prueba los formatos de auth conocidos y retorna el que funciona."""
        from app.core.config import settings

        probe_url = f"{self.base_url}/api/v1/workspaces/{self.workspace}/projects/{self.project_id}/"

        # Candidatos de clave: el configurado primero; si difiere del .env, también probamos el .env
        keys_to_try = [self._api_key]
        env_key = settings.PLANE_API_KEY
        if env_key and env_key != self._api_key:
            keys_to_try.append(env_key)

        for key in keys_to_try:
            if not key:
                continue
            masked = f"{key[:12]}..." if key else "(VACÍO)"
            logger.info(f"🔍 [AUTH] Probando token: {masked}")
            for fmt in _AUTH_FORMATS:
                headers = {**self.headers, **fmt(key)}
                try:
                    resp = await client.get(probe_url, headers=headers)
                    if resp.status_code == 200:
                        auth_header = list(fmt(key).keys())[0]
                        logger.info(f"✅ [AUTH] Método encontrado: '{auth_header}' con token {masked}")
                        # Si el key que funcionó es distinto al configurado, actualizarlo
                        if key != self._api_key:
                            logger.warning(
                                f"⚠️ [AUTH] Token de Firestore inválido; usando token de .env: {masked}"
                            )
                            self._api_key = key
                        return headers
                    logger.debug(f"↩️  [AUTH] {list(fmt('').keys())[0]} → {resp.status_code}")
                except Exception as e:
                    logger.debug(f"↩️  [AUTH] error: {e}")

        masked_current = f"{self._api_key[:12]}..." if self._api_key else "(VACÍO)"
        logger.error(
            f"❌ [AUTH] Ningún método de auth funciona para token {masked_current}. "
            "Verifica que el token esté vigente en Plane (Perfil → API Tokens)."
        )
        return None

    def _get_cache(self, key: str) -> Optional[Any]:
        return None

    def _set_cache(self, key: str, value: Any, expire: int = 300):
        pass

    def clear_cache(self, pattern: str = "plane:*"):
        self._working_auth = None  # limpiar también el método detectado

    # ── Motor de paginación ────────────────────────────────────────────────
    async def _fetch_all_pages(self, endpoint: str) -> List[Dict]:
        results = []
        pid = self.project_id.strip()
        ws = self.workspace.strip()
        url = f"{self.base_url}/api/v1/workspaces/{ws}/projects/{pid}/{endpoint.strip('/')}/"

        async with httpx.AsyncClient(timeout=40.0, verify=False) as client:
            # Detectar auth en el primer uso (o si fue reseteado por reconfigure/clear_cache)
            if self._working_auth is None:
                self._working_auth = await self._detect_auth(client)
                if self._working_auth is None:
                    logger.error(f"🚫 [FETCH] Abortando fetch de '{endpoint}': sin método de auth válido.")
                    return []

            page_count = 0
            while url:
                page_count += 1
                try:
                    resp = await client.get(url, headers=self._working_auth)

                    if resp.status_code in (401, 403):
                        # El token expiró en medio de la sesión — re-detectar una vez
                        logger.warning(f"⚠️ [FETCH] {resp.status_code} durante paginación, re-detectando auth...")
                        self._working_auth = await self._detect_auth(client)
                        if self._working_auth is None:
                            break
                        resp = await client.get(url, headers=self._working_auth)

                    if resp.status_code == 404 and "projects" in url:
                        new_id = await self._resolve_id(client)
                        if new_id:
                            self.project_id = new_id
                            url = url.replace(pid, new_id)
                            continue

                    if resp.status_code != 200:
                        logger.error(f"❌ Error en página {resp.status_code}: {resp.text[:200]}")
                        break

                    data = resp.json()
                    page_results = data.get('results', [])
                    results.extend(page_results)
                    url = data.get('next')
                except Exception as e:
                    logger.error(f"🔥 Error de conexión en paginación: {e}", exc_info=True)
                    break

        logger.info(f"✅ [FETCH] Complete: {endpoint} - Total pages: {page_count}, Total items: {len(results)}")
        return results

    async def _resolve_id(self, client: httpx.AsyncClient) -> Optional[str]:
        try:
            url = f"{self.base_url}/api/v1/workspaces/{self.workspace}/projects/"
            resp = await client.get(url, headers=self._working_auth or self.headers)
            if resp.status_code == 200:
                for p in resp.json().get('results', []):
                    if p.get('identifier') == self.project_id or p.get('name') == self.project_id:
                        return p.get('id')
        except Exception:
            pass
        return None

    # ── Métodos públicos de fetch ──────────────────────────────────────────
    async def fetch_modules(self) -> List[PlaneModule]:
        results = await self._fetch_all_pages("modules")
        valid = [
            PlaneModule(id=m['id'], name=m['name'])
            for m in results
            if isinstance(m, dict) and m.get('id') and m.get('name')
        ]
        logger.info(f"✨ Se han indexado {len(valid)} módulos.")
        return valid

    async def fetch_issues(self, force_fresh: bool = False) -> List[PlaneIssue]:
        results = await self._fetch_all_pages("issues")
        valid_issues = []
        for i_dict in results:
            if not isinstance(i_dict, dict):
                continue
            m_ids = i_dict.get('module_ids') or i_dict.get('modules') or []
            if i_dict.get('issue_module'):
                for im in i_dict['issue_module']:
                    m_id = im.get('module') if isinstance(im.get('module'), str) else im.get('module', {}).get('id')
                    if m_id and m_id not in m_ids:
                        m_ids.append(m_id)
            i_dict['module_ids'] = m_ids if isinstance(m_ids, list) else ([m_ids] if m_ids else [])
            st = i_dict.get('state')
            i_dict['state_id'] = st.get('id') if isinstance(st, dict) else st
            try:
                valid_issues.append(PlaneIssue(**i_dict))
            except Exception:
                continue
        return valid_issues

    async def fetch_labels(self) -> List[Dict]:
        results = await self._fetch_all_pages("labels")
        return [
            {"id": l["id"], "name": l.get("name", ""), "color": l.get("color", "#94a3b8")}
            for l in results
            if isinstance(l, dict) and l.get('id')
        ]

    async def fetch_states(self) -> List[PlaneState]:
        results = await self._fetch_all_pages("states")
        return [PlaneState(**s) for s in results if isinstance(s, dict)]

    async def fetch_latest_update(self) -> Optional[str]:
        pid = self.project_id.strip()
        ws = self.workspace.strip()
        url = f"{self.base_url}/api/v1/workspaces/{ws}/projects/{pid}/issues/"
        try:
            async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
                if self._working_auth is None:
                    self._working_auth = await self._detect_auth(client)
                if self._working_auth is None:
                    return None
                resp = await client.get(url, headers=self._working_auth)
                if resp.status_code == 200:
                    from datetime import datetime
                    latest = None
                    for issue in resp.json().get('results', []):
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

    async def test_auth(self) -> Dict:
        """Prueba explícita de autenticación. Útil para el endpoint de diagnóstico."""
        probe_url = f"{self.base_url}/api/v1/workspaces/{self.workspace}/projects/{self.project_id}/"
        masked = f"{self._api_key[:12]}..." if self._api_key else "(VACÍO)"
        results = []
        async with httpx.AsyncClient(timeout=10.0, verify=False) as client:
            for fmt in _AUTH_FORMATS:
                headers = {**self.headers, **fmt(self._api_key)}
                header_name = list(fmt("").keys())[0]
                try:
                    resp = await client.get(probe_url, headers=headers)
                    results.append({"header": header_name, "status": resp.status_code, "ok": resp.status_code == 200})
                except Exception as e:
                    results.append({"header": header_name, "status": "error", "ok": False, "error": str(e)})
        working = next((r for r in results if r["ok"]), None)
        return {
            "token_masked": masked,
            "workspace": self.workspace,
            "project_id": self.project_id,
            "base_url": self.base_url,
            "results": results,
            "working_method": working["header"] if working else None,
            "authenticated": working is not None,
        }


plane_client = PlaneClient()
