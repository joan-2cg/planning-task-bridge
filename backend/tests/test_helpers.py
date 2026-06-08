"""
Tests para funciones helper puras:
  - _serialize_labels (de plane.py)
  - calculate_priority_distribution (de analytics.py)
  - Casos edge de summarize_project y calculate_module_metrics
"""
import pytest
import json
from app.core.analytics import (
    calculate_state_distribution,
    calculate_priority_distribution,
    calculate_module_metrics,
    summarize_project,
)


# ── _serialize_labels ─────────────────────────────────────────────────────────
# Copiada aquí para tests aislados sin importar FastAPI

def _serialize_labels(labels_data):
    if labels_data is None:
        return []
    if isinstance(labels_data, list):
        items = labels_data
    elif isinstance(labels_data, str):
        try:
            items = json.loads(labels_data)
        except Exception:
            return []
    else:
        return []
    if not isinstance(items, list):
        return []
    serialized = []
    for label in items:
        if isinstance(label, dict):
            serialized.append({
                "name": label.get("name") or label.get("label", "Unknown"),
                "color": label.get("color") or "#94a3b8",
            })
        elif isinstance(label, str):
            serialized.append({"name": label, "color": "#94a3b8"})
    return serialized


class TestSerializeLabels:

    def test_none_returns_empty(self):
        assert _serialize_labels(None) == []

    def test_empty_list_returns_empty(self):
        assert _serialize_labels([]) == []

    def test_dict_list_with_color(self):
        result = _serialize_labels([{"name": "Backend", "color": "#ff0000"}])
        assert result == [{"name": "Backend", "color": "#ff0000"}]

    def test_dict_list_without_color_uses_default(self):
        result = _serialize_labels([{"name": "API"}])
        assert result[0]["color"] == "#94a3b8"

    def test_string_list(self):
        result = _serialize_labels(["backend", "api"])
        assert result[0] == {"name": "backend", "color": "#94a3b8"}
        assert result[1] == {"name": "api",     "color": "#94a3b8"}

    def test_json_string_input(self):
        labels_json = json.dumps([{"name": "Frontend", "color": "#0000ff"}])
        result = _serialize_labels(labels_json)
        assert result[0]["name"] == "Frontend"
        assert result[0]["color"] == "#0000ff"

    def test_invalid_json_string_returns_empty(self):
        assert _serialize_labels("not-valid-json") == []

    def test_uses_label_key_as_name_fallback(self):
        result = _serialize_labels([{"label": "Legacy Label"}])
        assert result[0]["name"] == "Legacy Label"

    def test_empty_name_uses_label_fallback(self):
        result = _serialize_labels([{"name": "", "label": "Fallback"}])
        assert result[0]["name"] == "Fallback"

    def test_mixed_list_of_dicts_and_strings(self):
        result = _serialize_labels([
            {"name": "Typed", "color": "#abc"},
            "plain-string",
        ])
        assert result[0] == {"name": "Typed",         "color": "#abc"}
        assert result[1] == {"name": "plain-string",  "color": "#94a3b8"}

    def test_non_list_non_string_returns_empty(self):
        assert _serialize_labels(42)     == []
        assert _serialize_labels(True)   == []
        assert _serialize_labels({})     == []


# ── calculate_priority_distribution ───────────────────────────────────────────

class TestCalculatePriorityDistribution:

    def test_basic_count(self):
        issues = [
            {"priority": "urgent"},
            {"priority": "high"},
            {"priority": "urgent"},
        ]
        result = calculate_priority_distribution(issues)
        assert result["urgent"] == 2
        assert result["high"] == 1

    def test_none_priority_becomes_no_priority(self):
        issues = [{"priority": None}, {"priority": None}]
        result = calculate_priority_distribution(issues)
        assert result["No Priority"] == 2

    def test_missing_priority_key_becomes_no_priority(self):
        result = calculate_priority_distribution([{}])
        assert result["No Priority"] == 1

    def test_empty_list(self):
        assert calculate_priority_distribution([]) == {}


# ── calculate_module_metrics — edge cases ─────────────────────────────────────

class TestCalculateModuleMetrics:

    def test_general_excluded_when_empty(self):
        """General se omite si nadie cae en él."""
        issues = [{"is_completed": True, "module_names": ["Legal"]}]
        modules = [{"id": "1", "name": "Legal"}]
        result = calculate_module_metrics(issues, modules)

        names = [m["name"] for m in result]
        assert "Legal" in names
        assert "General" not in names

    def test_general_included_when_has_issues(self):
        """General aparece cuando hay issues sin módulo."""
        issues = [{"is_completed": False, "module_names": []}]
        modules = []
        result = calculate_module_metrics(issues, modules)

        names = [m["name"] for m in result]
        assert "General" in names

    def test_general_always_last(self):
        issues = [
            {"is_completed": True,  "module_names": ["Z-Module"]},
            {"is_completed": False, "module_names": []},
        ]
        modules = [{"id": "z", "name": "Z-Module"}]
        result = calculate_module_metrics(issues, modules)

        assert result[-1]["name"] == "General"

    def test_progress_100_when_all_completed(self):
        issues = [
            {"is_completed": True, "module_names": ["Legal"]},
            {"is_completed": True, "module_names": ["Legal"]},
        ]
        modules = [{"id": "1", "name": "Legal"}]
        result = calculate_module_metrics(issues, modules)
        assert result[0]["progressPercentage"] == 100.0

    def test_progress_0_when_none_completed(self):
        issues = [{"is_completed": False, "module_names": ["Legal"]}]
        modules = [{"id": "1", "name": "Legal"}]
        result = calculate_module_metrics(issues, modules)
        assert result[0]["progressPercentage"] == 0.0

    def test_unknown_module_routes_to_general(self):
        """Issue con módulo no registrado cae en General."""
        issues = [{"is_completed": True, "module_names": ["Desconocido"]}]
        modules = []  # "Desconocido" no está registrado
        result = calculate_module_metrics(issues, modules)
        general = next(m for m in result if m["name"] == "General")
        assert general["completedIssues"] == 1


# ── summarize_project — edge cases ────────────────────────────────────────────

class TestSummarizeProject:

    def test_progress_rounded_to_one_decimal(self):
        issues = [
            {"is_completed": True,  "state_name": "Done",  "priority": "high", "module_names": []},
            {"is_completed": False, "state_name": "Todo",  "priority": "high", "module_names": []},
            {"is_completed": False, "state_name": "Todo",  "priority": "low",  "module_names": []},
        ]
        result = summarize_project(issues, [])
        # 1/3 = 33.3%
        assert result["progressPercentage"] == 33.3

    def test_single_issue_completed(self):
        issues = [{"is_completed": True, "state_name": "Done", "priority": "urgent", "module_names": []}]
        result = summarize_project(issues, [])
        assert result["progressPercentage"] == 100.0
        assert result["totalIssues"] == 1

    def test_total_modules_reflects_input(self):
        modules = [{"id": "1", "name": "A"}, {"id": "2", "name": "B"}]
        result = summarize_project([], modules)
        assert result["totalModules"] == 2

    def test_state_distribution_preserved(self):
        issues = [
            {"is_completed": False, "state_name": "Backlog",     "priority": None, "module_names": []},
            {"is_completed": False, "state_name": "Backlog",     "priority": None, "module_names": []},
            {"is_completed": True,  "state_name": "Certificado", "priority": None, "module_names": []},
        ]
        result = summarize_project(issues, [])
        assert result["stateDistribution"]["Backlog"] == 2
        assert result["stateDistribution"]["Certificado"] == 1
