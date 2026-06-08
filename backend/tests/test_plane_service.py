"""
Tests para PlaneService:
  - test_connection (OK, falla, excepción)
  - _detect_issue_modules (por IDs, por label MOD:, fallback General, combinado)
  - calculate_module_completion_stats
  - calculate_issue_stats_by_state / by_priority
  - extract_priorities / extract_cycles / extract_labels
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime
from app.services.plane_service import PlaneService
from app.schemas.plane import PlaneLabel, PlaneIssue, PlaneModule


# ── Factory ────────────────────────────────────────────────────────────────────

def _make_service():
    """PlaneService con todos los repos mockeados (sin Firestore real)."""
    svc = object.__new__(PlaneService)
    svc.issue_repo  = MagicMock()
    svc.state_repo  = MagicMock()
    svc.module_repo = MagicMock()
    svc.config_repo = MagicMock()
    svc.config_repo.get_value.return_value = None   # sin overrides en Firestore
    return svc


def _make_plane_issue(module_ids=None, label_details=None, labels=None, state_id=None):
    return PlaneIssue(
        id="issue-1",
        sequence_id=1,
        name="Tarea de prueba",
        state_id=state_id,
        module_ids=module_ids or [],
        label_details=label_details or [],
        labels=labels or [],
        created_at=datetime(2026, 1, 1),
        updated_at=datetime(2026, 1, 2),
    )


def _make_module(id="m1", name="Módulo Test"):
    return PlaneModule(id=id, name=name)


# ── test_connection ────────────────────────────────────────────────────────────

@pytest.mark.anyio
async def test_connection_true_when_authenticated():
    svc = _make_service()
    with patch("app.services.plane_service.plane_client") as mock_pc:
        mock_pc.reconfigure = MagicMock()
        mock_pc.test_auth = AsyncMock(return_value={"authenticated": True})
        result = await svc.test_connection()
    assert result is True


@pytest.mark.anyio
async def test_connection_false_when_not_authenticated():
    svc = _make_service()
    with patch("app.services.plane_service.plane_client") as mock_pc:
        mock_pc.reconfigure = MagicMock()
        mock_pc.test_auth = AsyncMock(return_value={"authenticated": False})
        result = await svc.test_connection()
    assert result is False


@pytest.mark.anyio
async def test_connection_false_on_exception():
    svc = _make_service()
    with patch("app.services.plane_service.plane_client") as mock_pc:
        mock_pc.reconfigure = MagicMock()
        mock_pc.test_auth = AsyncMock(side_effect=ConnectionError("timeout"))
        result = await svc.test_connection()
    assert result is False


# ── _detect_issue_modules ──────────────────────────────────────────────────────

def test_detect_issue_modules_by_module_ids():
    svc = _make_service()
    issue = _make_plane_issue(module_ids=["m1", "m2"])
    mod_map = {"m1": "Tutelas", "m2": "Conciliaciones"}

    result = svc._detect_issue_modules(issue, mod_map)

    assert "Tutelas" in result
    assert "Conciliaciones" in result
    assert "General" not in result


def test_detect_issue_modules_by_mod_label():
    svc = _make_service()
    labels = [
        PlaneLabel(id="l1", name="MOD: Flujo Judicial"),
        PlaneLabel(id="l2", name="backend"),   # no es MOD: → ignorado
    ]
    issue = _make_plane_issue(label_details=labels)

    result = svc._detect_issue_modules(issue, {})

    assert "Flujo Judicial" in result
    assert "backend" not in result
    assert "General" not in result


def test_detect_issue_modules_fallback_to_general():
    svc = _make_service()
    issue = _make_plane_issue()  # sin módulos ni labels MOD:

    result = svc._detect_issue_modules(issue, {})

    assert result == ["General"]


def test_detect_issue_modules_combines_ids_and_labels():
    svc = _make_service()
    labels = [PlaneLabel(id="l1", name="MOD: Módulo Extra")]
    issue = _make_plane_issue(module_ids=["m1"], label_details=labels)
    mod_map = {"m1": "Módulo Base"}

    result = svc._detect_issue_modules(issue, mod_map)

    assert "Módulo Base" in result
    assert "Módulo Extra" in result
    assert "General" not in result


def test_detect_issue_modules_unknown_ids_ignored():
    """IDs de módulo que no están en el mapa no generan entradas vacías."""
    svc = _make_service()
    issue = _make_plane_issue(module_ids=["unknown-id"])

    result = svc._detect_issue_modules(issue, {})

    # unknown-id no se pudo resolver; sin labels MOD: → fallback a General
    assert result == ["General"]


# ── calculate_module_completion_stats ──────────────────────────────────────────

def _mock_state(group, name):
    s = MagicMock()
    s.group = group
    s.name = name
    return s


def test_calculate_module_completion_stats_basic():
    svc = _make_service()

    issue1 = MagicMock(); issue1.state_id = "s_done"; issue1.module_ids = ["m1"]
    issue2 = MagicMock(); issue2.state_id = "s_todo"; issue2.module_ids = ["m1"]
    issue3 = MagicMock(); issue3.state_id = "s_done"; issue3.module_ids = []   # → General

    state_map = {
        "s_done": _mock_state("completed", "Done"),
        "s_todo": _mock_state("unstarted", "Todo"),
    }
    result = svc.calculate_module_completion_stats([issue1, issue2, issue3], state_map)

    assert result["m1"]["total"] == 2
    assert result["m1"]["completed"] == 1
    assert result["m1"]["percentage"] == 50.0

    assert result["General"]["total"] == 1
    assert result["General"]["completed"] == 1
    assert result["General"]["percentage"] == 100.0


def test_calculate_module_completion_stats_certified_state():
    """Estados CERTIFIED/DONE también cuentan como completados."""
    svc = _make_service()

    issue = MagicMock(); issue.state_id = "s_cert"; issue.module_ids = ["m1"]
    state_map = {"s_cert": _mock_state("started", "CERTIFIED")}

    result = svc.calculate_module_completion_stats([issue], state_map)

    assert result["m1"]["completed"] == 1


def test_calculate_module_completion_stats_empty():
    svc = _make_service()
    result = svc.calculate_module_completion_stats([], {})
    assert result == {}


# ── calculate_issue_stats_by_state ────────────────────────────────────────────

def test_calculate_issue_stats_by_state_counts():
    svc = _make_service()
    state = MagicMock(); state.name = "In Progress"
    issue1 = MagicMock(); issue1.state_id = "s1"
    issue2 = MagicMock(); issue2.state_id = "s1"
    issue3 = MagicMock(); issue3.state_id = "s_missing"  # no en state_map

    result = svc.calculate_issue_stats_by_state(
        [issue1, issue2, issue3], {"s1": state}
    )

    assert result["In Progress"] == 2
    assert result["Unknown"] == 1


def test_calculate_issue_stats_by_state_empty():
    svc = _make_service()
    assert svc.calculate_issue_stats_by_state([], {}) == {}


# ── calculate_issue_stats_by_priority ─────────────────────────────────────────

def test_calculate_issue_stats_by_priority():
    svc = _make_service()
    issues = [
        MagicMock(priority="urgent"),
        MagicMock(priority="high"),
        MagicMock(priority="urgent"),
        MagicMock(priority=None),        # → "No priority"
    ]
    result = svc.calculate_issue_stats_by_priority(issues)

    assert result["urgent"] == 2
    assert result["high"] == 1
    assert result["No priority"] == 1


# ── extract_priorities_from_issues ─────────────────────────────────────────────

def test_extract_priorities_from_issues():
    svc = _make_service()
    issues = [
        MagicMock(priority="urgent"),
        MagicMock(priority="high"),
        MagicMock(priority="urgent"),  # duplicado
        MagicMock(priority=None),      # ignorado
    ]
    result = svc.extract_priorities_from_issues(issues)

    assert "urgent" in result
    assert "high" in result
    assert None not in result
    assert len(result) == 2


def test_extract_priorities_empty():
    svc = _make_service()
    assert svc.extract_priorities_from_issues([]) == set()


# ── extract_cycles_from_issues ─────────────────────────────────────────────────

def test_extract_cycles_from_issues():
    svc = _make_service()
    issues = [
        MagicMock(cycle_id="c1", cycle_name="Sprint 1"),
        MagicMock(cycle_id="c2", cycle_name="Sprint 2"),
        MagicMock(cycle_id="c1", cycle_name="Sprint 1"),  # duplicado
        MagicMock(cycle_id=None, cycle_name=None),        # ignorado
    ]
    result = svc.extract_cycles_from_issues(issues)

    assert result == {"c1": "Sprint 1", "c2": "Sprint 2"}


def test_extract_cycles_cycle_name_fallback():
    """Si cycle_name es None, genera un nombre por defecto."""
    svc = _make_service()
    issues = [MagicMock(cycle_id="c1", cycle_name=None)]
    result = svc.extract_cycles_from_issues(issues)

    assert "c1" in result
    assert result["c1"].startswith("Cycle ")


# ── extract_labels_from_issues ─────────────────────────────────────────────────

def test_extract_labels_from_label_details():
    svc = _make_service()
    issue = MagicMock()
    issue.label_details = [PlaneLabel(id="l1", name="Backend", color="#ff0000")]
    issue.labels = []

    result = svc.extract_labels_from_issues([issue])

    assert any(l["name"] == "Backend" and l["color"] == "#ff0000" for l in result)


def test_extract_labels_from_labels_list_of_dicts():
    svc = _make_service()
    issue = MagicMock()
    issue.label_details = []
    issue.labels = [{"name": "Frontend", "color": "#0000ff"}, {"name": "API"}]

    result = svc.extract_labels_from_issues([issue])

    names = [l["name"] for l in result]
    assert "Frontend" in names
    assert "API" in names


def test_extract_labels_from_string_labels():
    svc = _make_service()
    issue = MagicMock()
    issue.label_details = []
    issue.labels = ["backend", "api"]

    result = svc.extract_labels_from_issues([issue])

    names = [l["name"] for l in result]
    assert "backend" in names
    assert "api" in names


def test_extract_labels_deduplicates():
    """Labels con el mismo nombre no se duplican."""
    svc = _make_service()
    issue1 = MagicMock()
    issue1.label_details = [PlaneLabel(id="l1", name="Backend", color="#f00")]
    issue1.labels = []

    issue2 = MagicMock()
    issue2.label_details = [PlaneLabel(id="l2", name="Backend", color="#f00")]
    issue2.labels = []

    result = svc.extract_labels_from_issues([issue1, issue2])

    assert len([l for l in result if l["name"] == "Backend"]) == 1


def test_extract_labels_empty():
    svc = _make_service()
    issue = MagicMock()
    issue.label_details = []
    issue.labels = []

    result = svc.extract_labels_from_issues([issue])

    assert result == []
