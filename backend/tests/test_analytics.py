import pytest
from app.core.analytics import calculate_state_distribution, calculate_module_metrics, summarize_project

def test_calculate_state_distribution():
    issues = [
        {"state_name": "Done"},
        {"state_name": "Done"},
        {"state_name": "In Progress"},
        {"state_name": "Todo"},
    ]
    dist = calculate_state_distribution(issues)
    assert dist["Done"] == 2
    assert dist["In Progress"] == 1
    assert dist["Todo"] == 1
    assert len(dist) == 3

def test_calculate_module_metrics_with_general_fallback():
    issues = [
        {"is_completed": True, "module_names": ["Module A"]},
        {"is_completed": False, "module_names": []}, # Should go to General
        {"is_completed": True, "module_names": ["Module B"]},
    ]
    modules = [
        {"id": "1", "name": "Module A"},
        {"id": "2", "name": "Module B"},
    ]
    metrics = calculate_module_metrics(issues, modules)
    
    # Sort check: Module A, Module B, then General
    assert metrics[0]["name"] == "Module A"
    assert metrics[1]["name"] == "Module B"
    assert metrics[2]["name"] == "General"
    
    # Module A: 1 total, 1 completed -> 100%
    assert metrics[0]["totalIssues"] == 1
    assert metrics[0]["progressPercentage"] == 100.0
    
    # General: 1 total, 0 completed -> 0%
    assert metrics[2]["totalIssues"] == 1
    assert metrics[2]["completedIssues"] == 0

def test_summarize_project_empty():
    stats = summarize_project([], [])
    assert stats["totalIssues"] == 0
    assert stats["progressPercentage"] == 0
    assert stats["moduleStats"] == []

def test_summarize_project_full():
    issues = [
        {"is_completed": True, "state_name": "Done", "priority": "High", "module_names": ["Legal"]},
        {"is_completed": False, "state_name": "Todo", "priority": "Medium", "module_names": ["Legal"]},
    ]
    modules = [{"id": "L1", "name": "Legal"}]
    summary = summarize_project(issues, modules)
    
    assert summary["totalIssues"] == 2
    assert summary["progressPercentage"] == 50.0
    assert summary["stateDistribution"]["Done"] == 1
    assert summary["priorityDistribution"]["High"] == 1
    assert len(summary["moduleStats"]) == 1
    assert summary["moduleStats"][0]["name"] == "Legal"
    assert summary["moduleStats"][0]["progressPercentage"] == 50.0
