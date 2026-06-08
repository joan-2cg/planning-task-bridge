"""
Tests para SyncService:
  - _process_modules (ok, error individual)
  - _process_states
  - _process_issues (resolución de labels, error individual)
  - sync_project_data (flujo completo con mocks)
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime
from app.services.sync_service import SyncService
from app.schemas.plane import PlaneModule, PlaneState, PlaneIssue, PlaneAssignee


# ── Factories ──────────────────────────────────────────────────────────────────

def _make_svc():
    """SyncService con repositorios mockeados."""
    db = MagicMock()
    svc = SyncService.__new__(SyncService)
    svc.db = db
    svc.issue_repo  = MagicMock()
    svc.state_repo  = MagicMock()
    svc.module_repo = MagicMock()
    return svc


def _plane_module(id="m1", name="Módulo A"):
    return PlaneModule(id=id, name=name)


def _plane_state(id="s1", name="Done", group="completed", color="#00ff00"):
    return PlaneState(id=id, name=name, group=group, color=color)


def _plane_issue(id="issue-1", seq=1, labels=None, state_id=None):
    return PlaneIssue(
        id=id,
        sequence_id=seq,
        name="Tarea test",
        priority="high",
        state_id=state_id,
        assignee_details=[],
        labels=labels or [],
        created_at=datetime(2026, 1, 1),
        updated_at=datetime(2026, 1, 2),
        project_detail={"identifier": "GJD"},
    )


# ── _process_modules ───────────────────────────────────────────────────────────

def test_process_modules_creates_all():
    svc = _make_svc()
    modules = [_plane_module("m1", "Tutelas"), _plane_module("m2", "Conciliaciones")]
    sync_time = datetime.utcnow()

    count = svc._process_modules(modules, sync_time)

    assert count == 2
    assert svc.module_repo.create_or_update.call_count == 2


def test_process_modules_payload_includes_required_fields():
    svc = _make_svc()
    sync_time = datetime.utcnow()

    svc._process_modules([_plane_module("m1", "Tutelas")], sync_time)

    call_data = svc.module_repo.create_or_update.call_args[0][0]
    assert call_data["id"] == "m1"
    assert call_data["name"] == "Tutelas"
    assert call_data["sync_date"] == sync_time


def test_process_modules_skips_on_repo_error():
    svc = _make_svc()
    svc.module_repo.create_or_update.side_effect = Exception("Firestore error")

    count = svc._process_modules([_plane_module()], datetime.utcnow())

    assert count == 0


def test_process_modules_partial_error():
    """Si falla un módulo, los demás siguen procesándose."""
    svc = _make_svc()
    call_count = {"n": 0}

    def side_effect(data):
        call_count["n"] += 1
        if call_count["n"] == 1:
            raise Exception("error en m1")

    svc.module_repo.create_or_update.side_effect = side_effect
    modules = [_plane_module("m1"), _plane_module("m2")]

    count = svc._process_modules(modules, datetime.utcnow())

    # m1 falló, m2 ok → 1 exitoso
    assert count == 1


# ── _process_states ────────────────────────────────────────────────────────────

def test_process_states_calls_repo_for_each():
    svc = _make_svc()
    states = [
        _plane_state("s1", "Done",    "completed"),
        _plane_state("s2", "Todo",    "unstarted"),
        _plane_state("s3", "Blocked", "started"),
    ]
    svc._process_states(states)

    assert svc.state_repo.create_or_update.call_count == 3


def test_process_states_payload_structure():
    svc = _make_svc()
    svc._process_states([_plane_state("s1", "Done", "completed", "#00ff00")])

    call_data = svc.state_repo.create_or_update.call_args[0][0]
    assert call_data["id"] == "s1"
    assert call_data["name"] == "Done"
    assert call_data["group"] == "completed"
    assert call_data["color"] == "#00ff00"


def test_process_states_empty_list():
    svc = _make_svc()
    svc._process_states([])
    svc.state_repo.create_or_update.assert_not_called()


# ── _process_issues ────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_process_issues_resolves_known_labels():
    svc = _make_svc()
    issue = _plane_issue(labels=["l1", "l2"])
    catalog = {
        "l1": {"name": "Backend", "color": "#ff0000"},
        "l2": {"name": "API",     "color": "#00ff00"},
    }

    _, count = await svc._process_issues([issue], catalog, datetime.utcnow())

    assert count == 1
    call_data = svc.issue_repo.create_or_update.call_args[0][0]
    assert len(call_data["labels"]) == 2
    label_names = [l["name"] for l in call_data["labels"]]
    assert "Backend" in label_names
    assert "API" in label_names


@pytest.mark.anyio
async def test_process_issues_unknown_label_ids_skipped():
    svc = _make_svc()
    issue = _plane_issue(labels=["unknown-id"])

    _, count = await svc._process_issues([issue], {}, datetime.utcnow())

    assert count == 1
    call_data = svc.issue_repo.create_or_update.call_args[0][0]
    assert call_data["labels"] == []


@pytest.mark.anyio
async def test_process_issues_continues_on_repo_error():
    svc = _make_svc()
    svc.issue_repo.create_or_update.side_effect = Exception("Firestore error")

    _, count = await svc._process_issues([_plane_issue()], {}, datetime.utcnow())

    assert count == 0


@pytest.mark.anyio
async def test_process_issues_payload_includes_project_identifier():
    svc = _make_svc()
    issue = _plane_issue()

    await svc._process_issues([issue], {}, datetime.utcnow())

    call_data = svc.issue_repo.create_or_update.call_args[0][0]
    assert call_data["project_identifier"] == "GJD"


@pytest.mark.anyio
async def test_process_issues_multiple_issues():
    svc = _make_svc()
    issues = [_plane_issue("i1", 1), _plane_issue("i2", 2), _plane_issue("i3", 3)]

    _, count = await svc._process_issues(issues, {}, datetime.utcnow())

    assert count == 3
    assert svc.issue_repo.create_or_update.call_count == 3


# ── sync_project_data ─────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_sync_project_data_full_flow():
    """Verifica que sync_project_data orquesta correctamente todos los pasos."""
    db = MagicMock()

    with patch("app.services.sync_service.SystemConfigRepository") as MockCfg, \
         patch("app.services.sync_service.plane_client") as mock_pc, \
         patch("app.services.sync_service.settings") as mock_settings, \
         patch("app.services.achievements_service.AchievementsService") as MockAch:

        # Settings
        mock_settings.PLANE_API_KEY      = "plane_api_test_key_00000"
        mock_settings.PLANE_BASE_URL     = "https://plane.test"
        mock_settings.PLANE_WORKSPACE_SLUG = "ws"
        mock_settings.PLANE_PROJECT_ID   = "proj"

        # Config repo (sin overrides)
        cfg = MagicMock()
        cfg.get_value.return_value = None
        cfg.set_config = MagicMock()
        MockCfg.return_value = cfg

        # Plane client
        mock_pc.fetch_modules    = AsyncMock(return_value=[])
        mock_pc.fetch_states     = AsyncMock(return_value=[])
        mock_pc.fetch_labels     = AsyncMock(return_value=[])
        mock_pc.fetch_issues     = AsyncMock(return_value=[])
        mock_pc._fetch_all_pages = AsyncMock(return_value=[])
        mock_pc.reconfigure      = MagicMock()
        mock_pc.clear_cache      = MagicMock()

        # AchievementsService (importado localmente en el método)
        MockAch.return_value.generate_snapshot = AsyncMock(return_value={})

        svc = SyncService(db)
        svc.issue_repo.delete_before  = MagicMock()
        svc.module_repo.delete_before = MagicMock()

        result = await svc.sync_project_data()

    assert result["status"] == "success"
    assert "modules_synced" in result
    assert "issues_synced" in result
    mock_pc.reconfigure.assert_called_once()
    mock_pc.clear_cache.assert_called_once()


@pytest.mark.anyio
async def test_sync_project_data_uses_firestore_config_when_present():
    """Si Firestore tiene config, se usa en reconfigure."""
    db = MagicMock()

    with patch("app.services.sync_service.SystemConfigRepository") as MockCfg, \
         patch("app.services.sync_service.plane_client") as mock_pc, \
         patch("app.services.sync_service.settings") as mock_settings, \
         patch("app.services.achievements_service.AchievementsService") as MockAch:

        mock_settings.PLANE_API_KEY        = "plane_api_env_key_000000"
        mock_settings.PLANE_BASE_URL       = "https://plane.test"
        mock_settings.PLANE_WORKSPACE_SLUG = "ws"
        mock_settings.PLANE_PROJECT_ID     = "proj"

        cfg = MagicMock()
        # Simula que Firestore tiene un key distinto
        def get_value_side(key):
            return {
                "PLANE_API_KEY": "plane_api_firestore_key000",
                "PLANE_BASE_URL": "https://custom.plane.co",
                "PLANE_WORKSPACE_SLUG": "custom-ws",
                "PLANE_PROJECT_ID": "custom-pid",
            }.get(key)

        cfg.get_value.side_effect = get_value_side
        cfg.set_config = MagicMock()
        MockCfg.return_value = cfg

        mock_pc.fetch_modules    = AsyncMock(return_value=[])
        mock_pc.fetch_states     = AsyncMock(return_value=[])
        mock_pc.fetch_labels     = AsyncMock(return_value=[])
        mock_pc.fetch_issues     = AsyncMock(return_value=[])
        mock_pc._fetch_all_pages = AsyncMock(return_value=[])
        mock_pc.reconfigure      = MagicMock()
        mock_pc.clear_cache      = MagicMock()
        MockAch.return_value.generate_snapshot = AsyncMock(return_value={})

        svc = SyncService(db)
        svc.issue_repo.delete_before  = MagicMock()
        svc.module_repo.delete_before = MagicMock()

        await svc.sync_project_data()

    call_kwargs = mock_pc.reconfigure.call_args[1]
    assert call_kwargs["api_key"] == "plane_api_firestore_key000"
    assert call_kwargs["base_url"] == "https://custom.plane.co"


@pytest.mark.anyio
async def test_sync_project_data_records_last_sync_time():
    """Después de un sync exitoso, se guarda LAST_SYNC_TIME en Firestore."""
    db = MagicMock()

    with patch("app.services.sync_service.SystemConfigRepository") as MockCfg, \
         patch("app.services.sync_service.plane_client") as mock_pc, \
         patch("app.services.sync_service.settings") as mock_settings, \
         patch("app.services.achievements_service.AchievementsService") as MockAch:

        mock_settings.PLANE_API_KEY        = "plane_api_key"
        mock_settings.PLANE_BASE_URL       = "https://plane.test"
        mock_settings.PLANE_WORKSPACE_SLUG = "ws"
        mock_settings.PLANE_PROJECT_ID     = "pid"

        cfg = MagicMock()
        cfg.get_value.return_value = None
        cfg.set_config = MagicMock()
        MockCfg.return_value = cfg

        mock_pc.fetch_modules    = AsyncMock(return_value=[])
        mock_pc.fetch_states     = AsyncMock(return_value=[])
        mock_pc.fetch_labels     = AsyncMock(return_value=[])
        mock_pc.fetch_issues     = AsyncMock(return_value=[])
        mock_pc._fetch_all_pages = AsyncMock(return_value=[])
        mock_pc.reconfigure      = MagicMock()
        mock_pc.clear_cache      = MagicMock()
        MockAch.return_value.generate_snapshot = AsyncMock(return_value={})

        svc = SyncService(db)
        svc.issue_repo.delete_before  = MagicMock()
        svc.module_repo.delete_before = MagicMock()

        await svc.sync_project_data()

    # Verifica que se llamó set_config con LAST_SYNC_TIME
    set_calls = [c[0][0] for c in cfg.set_config.call_args_list]
    assert "LAST_SYNC_TIME" in set_calls
