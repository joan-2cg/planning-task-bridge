"""
Tests para PlaneClient:
  - Detección de auth (token principal, fallback a .env, todos fallan)
  - reconfigure / clear_cache
  - _fetch_all_pages (paginación, error 401, sin auth)
  - fetch_modules / fetch_states / fetch_labels
  - test_auth
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.services.plane_client import PlaneClient
from app.schemas.plane import PlaneModule, PlaneState


# ── Helpers ────────────────────────────────────────────────────────────────────

def _make_client(current_key="plane_api_current_000000", env_key="plane_api_env_00000000"):
    """Crea un PlaneClient sin pasar por __init__ (evita leer settings reales)."""
    c = object.__new__(PlaneClient)
    c.workspace = "test-workspace"
    c.project_id = "test-project-id"
    c._api_key = current_key
    c.base_url = "https://plane.test"
    c._working_auth = None
    c.headers = {"Content-Type": "application/json"}
    return c, env_key


def _resp(status=200, data=None):
    r = MagicMock()
    r.status_code = status
    r.json.return_value = data or {}
    r.text = ""
    return r


# ── _detect_auth ───────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_detect_auth_primary_key_succeeds():
    """Token configurado funciona con el primer formato → retorna headers."""
    client, env_key = _make_client()
    http = AsyncMock()
    http.get.return_value = _resp(200)

    with patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        result = await client._detect_auth(http)

    assert result is not None
    # El _api_key no debería haber cambiado
    assert client._api_key == "plane_api_current_000000"


@pytest.mark.anyio
async def test_detect_auth_fallback_to_env_key():
    """Token de Firestore (stale) falla → fallback al token del .env funciona."""
    client, env_key = _make_client(
        current_key="plane_api_stale_00000000",
        env_key="plane_api_fresh_00000000",
    )
    http = AsyncMock()

    def side_effect(url, headers):
        # El token stale siempre devuelve 403; el fresh devuelve 200
        if "stale" in str(headers):
            return _resp(403)
        return _resp(200)

    http.get.side_effect = side_effect

    with patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        result = await client._detect_auth(http)

    assert result is not None
    # Debe haber actualizado _api_key al token que funcionó
    assert client._api_key == "plane_api_fresh_00000000"


@pytest.mark.anyio
async def test_detect_auth_all_keys_fail():
    """Todos los tokens y formatos devuelven 403 → retorna None."""
    client, env_key = _make_client()
    http = AsyncMock()
    http.get.return_value = _resp(403)

    with patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        result = await client._detect_auth(http)

    assert result is None


@pytest.mark.anyio
async def test_detect_auth_same_key_no_duplicate_calls():
    """Si current_key == env_key, solo se prueba una vez (no hay duplicado)."""
    client, _ = _make_client(
        current_key="plane_api_same_key_here00",
        env_key="plane_api_same_key_here00",
    )
    http = AsyncMock()
    http.get.return_value = _resp(200)

    with patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = "plane_api_same_key_here00"
        await client._detect_auth(http)

    # Con 1 sola key y 3 formatos, el primer éxito debe cortar la búsqueda
    assert http.get.call_count == 1


@pytest.mark.anyio
async def test_detect_auth_tries_all_formats():
    """Con una key válida que solo acepta el formato Bearer, prueba los 3 formatos."""
    client, env_key = _make_client()
    http = AsyncMock()
    call_count = {"n": 0}

    def side_effect(url, headers):
        call_count["n"] += 1
        # Solo acepta Authorization: Bearer
        if "Authorization" in headers:
            return _resp(200)
        return _resp(403)

    http.get.side_effect = side_effect

    with patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        result = await client._detect_auth(http)

    assert result is not None
    assert "Authorization" in result


# ── reconfigure ────────────────────────────────────────────────────────────────

def test_reconfigure_updates_all_fields():
    client, _ = _make_client()
    client._working_auth = {"Authorization": "Bearer old"}

    client.reconfigure(
        base_url="https://new.plane.co/api/v1",
        api_key="plane_api_new_key_12345678",
        workspace_slug="new-workspace",
        project_id="new-project-id",
    )

    assert client.workspace == "new-workspace"
    assert client.project_id == "new-project-id"
    assert client._api_key == "plane_api_new_key_12345678"
    assert client.base_url == "https://new.plane.co"   # strips /api/v1
    assert client._working_auth is None                 # fuerza re-detección


def test_reconfigure_ignores_empty_values():
    client, _ = _make_client()
    original_key = client._api_key

    client.reconfigure(base_url="", api_key="", workspace_slug="", project_id="")

    assert client._api_key == original_key  # no tocó nada


def test_reconfigure_strips_trailing_slash():
    client, _ = _make_client()

    client.reconfigure(
        base_url="https://plane.example.com/",
        api_key="plane_api_key_000000000000",
        workspace_slug="ws",
        project_id="pid",
    )

    assert not client.base_url.endswith("/")


# ── clear_cache ────────────────────────────────────────────────────────────────

def test_clear_cache_resets_working_auth():
    client, _ = _make_client()
    client._working_auth = {"x-api-key": "sometoken"}

    client.clear_cache()

    assert client._working_auth is None


# ── _fetch_all_pages ───────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_fetch_all_pages_single_page():
    """Página única sin 'next' devuelve los resultados correctamente."""
    client, env_key = _make_client()
    items = [{"id": "i1"}, {"id": "i2"}]

    with patch("httpx.AsyncClient") as MockHTTP, \
         patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.side_effect = [
            _resp(200),                                # probe de auth
            _resp(200, {"results": items, "next": None}),  # página 1
        ]
        result = await client._fetch_all_pages("issues")

    assert result == items


@pytest.mark.anyio
async def test_fetch_all_pages_multi_page():
    """Pagina hasta que 'next' sea None/falsy."""
    client, env_key = _make_client()
    page1 = [{"id": "i1"}]
    page2 = [{"id": "i2"}]

    with patch("httpx.AsyncClient") as MockHTTP, \
         patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.side_effect = [
            _resp(200),                                                      # auth probe
            _resp(200, {"results": page1, "next": "https://plane.test/p2"}), # página 1
            _resp(200, {"results": page2, "next": None}),                    # página 2
        ]
        result = await client._fetch_all_pages("issues")

    assert len(result) == 2
    assert result[0]["id"] == "i1"
    assert result[1]["id"] == "i2"


@pytest.mark.anyio
async def test_fetch_all_pages_auth_failure_returns_empty():
    """Sin auth válido, retorna lista vacía."""
    client, env_key = _make_client()

    with patch("httpx.AsyncClient") as MockHTTP, \
         patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.return_value = _resp(403)
        result = await client._fetch_all_pages("issues")

    assert result == []


@pytest.mark.anyio
async def test_fetch_all_pages_reauth_on_mid_session_401():
    """Un 401 durante paginación dispara re-detección y reintenta."""
    client, env_key = _make_client()
    items = [{"id": "i1"}]

    with patch("httpx.AsyncClient") as MockHTTP, \
         patch("app.core.config.settings") as s:
        s.PLANE_API_KEY = env_key
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.side_effect = [
            _resp(200),                                       # auth probe inicial
            _resp(401),                                       # 401 en primera página
            _resp(200),                                       # re-probe auth
            _resp(200, {"results": items, "next": None}),     # retry página con nuevo auth
        ]
        result = await client._fetch_all_pages("issues")

    assert result == items


# ── fetch_modules ──────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_fetch_modules_returns_valid_modules():
    client, _ = _make_client()
    raw = [{"id": "m1", "name": "Tutelas"}, {"id": "m2", "name": "Conciliaciones"}]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_modules()

    assert len(result) == 2
    assert all(isinstance(m, PlaneModule) for m in result)
    assert result[0].name == "Tutelas"


@pytest.mark.anyio
async def test_fetch_modules_filters_invalid_entries():
    """Entradas sin id o sin name se descartan silenciosamente."""
    client, _ = _make_client()
    raw = [
        {"id": "m1", "name": "Válido"},
        {"id": "",   "name": "Sin ID"},     # descartado
        {"id": "m3", "name": ""},           # descartado
        {"name": "No id key"},              # descartado
    ]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_modules()

    assert len(result) == 1
    assert result[0].id == "m1"


# ── fetch_states ───────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_fetch_states_returns_plane_state_objects():
    client, _ = _make_client()
    raw = [
        {"id": "s1", "name": "Done",    "group": "completed", "color": "#00ff00"},
        {"id": "s2", "name": "Todo",    "group": "unstarted",  "color": "#aaaaaa"},
        {"id": "s3", "name": "Blocked", "group": "started",    "color": "#ff0000"},
    ]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_states()

    assert len(result) == 3
    assert all(isinstance(s, PlaneState) for s in result)
    assert result[0].group == "completed"


# ── fetch_labels ───────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_fetch_labels_returns_dicts_with_default_color():
    client, _ = _make_client()
    raw = [
        {"id": "l1", "name": "Backend",  "color": "#ff0000"},
        {"id": "l2", "name": "Frontend"},          # sin color → default
        {"name": "Sin ID"},                         # descartado (sin id)
    ]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_labels()

    assert len(result) == 2
    assert result[0] == {"id": "l1", "name": "Backend", "color": "#ff0000"}
    assert result[1]["color"] == "#94a3b8"  # color por defecto


# ── fetch_issues ───────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_fetch_issues_parses_module_ids_and_state_id():
    """fetch_issues parsea correctamente module_ids y state_id desde dict de estado."""
    client, _ = _make_client()
    raw = [{
        "id": "issue-1",
        "sequence_id": 42,
        "name": "Tarea de prueba",
        "module_ids": ["m1", "m2"],
        "state": {"id": "s_done", "name": "Done"},
        "priority": "high",
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-02T00:00:00Z",
        "assignee_details": [],
        "label_details": [],
        "labels": [],
    }]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_issues()

    assert len(result) == 1
    assert result[0].state_id == "s_done"
    assert "m1" in result[0].module_ids


@pytest.mark.anyio
async def test_fetch_issues_skips_invalid_dicts():
    """Entradas que no son dict o que no pasan la validación Pydantic se ignoran."""
    client, _ = _make_client()
    raw = [
        "not-a-dict",
        {"id": "issue-ok", "sequence_id": 1, "name": "OK",
         "created_at": "2026-01-01T00:00:00Z", "updated_at": "2026-01-01T00:00:00Z"},
        {"id": "issue-bad"},  # faltan campos requeridos → ignorado
    ]

    with patch.object(client, "_fetch_all_pages", AsyncMock(return_value=raw)):
        result = await client.fetch_issues()

    assert len(result) == 1
    assert result[0].id == "issue-ok"


# ── test_auth ──────────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_test_auth_returns_working_method():
    """test_auth retorna el primer formato que devuelve 200."""
    client, _ = _make_client(current_key="plane_api_working_key000")

    with patch("httpx.AsyncClient") as MockHTTP:
        instance = MockHTTP.return_value.__aenter__.return_value
        # Solo x-api-key funciona
        instance.get.side_effect = [
            _resp(200),   # x-api-key → OK
            _resp(403),   # Authorization: Bearer
            _resp(403),   # X-Api-Key
        ]
        result = await client.test_auth()

    assert result["authenticated"] is True
    assert result["working_method"] == "x-api-key"
    assert len(result["results"]) == 3


@pytest.mark.anyio
async def test_test_auth_all_formats_fail():
    """test_auth devuelve authenticated=False cuando todos los formatos fallan."""
    client, _ = _make_client()

    with patch("httpx.AsyncClient") as MockHTTP:
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.return_value = _resp(403)
        result = await client.test_auth()

    assert result["authenticated"] is False
    assert result["working_method"] is None
    assert all(not r["ok"] for r in result["results"])


@pytest.mark.anyio
async def test_test_auth_includes_metadata():
    """test_auth incluye workspace, project_id y base_url en el resultado."""
    client, _ = _make_client()

    with patch("httpx.AsyncClient") as MockHTTP:
        instance = MockHTTP.return_value.__aenter__.return_value
        instance.get.return_value = _resp(200)
        result = await client.test_auth()

    assert result["workspace"] == "test-workspace"
    assert result["project_id"] == "test-project-id"
    assert result["base_url"] == "https://plane.test"
    assert "token_masked" in result
