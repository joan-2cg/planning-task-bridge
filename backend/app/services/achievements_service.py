"""
AchievementsService — Motor de logros inteligente del GJD Monitor.

Responsabilidades:
  1. generate_snapshot()  → Agrega tareas completadas por etiqueta/ciclo y guarda en Firestore.
  2. get_summary()        → Lee el historial y calcula los 3 horizontes temporales.
  3. _build_narrative()   → Llama a Claude API para generar texto en español.
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from google.cloud.firestore import Client

from app.repositories.plane import (
    ProjectIssueRepository,
    ProjectStateRepository,
    ProjectModuleRepository,
    AchievementsLogRepository,
)

logger = logging.getLogger(__name__)

# Estados considerados "completados"
COMPLETED_STATE_GROUPS = {"completed", "done"}
COMPLETED_STATE_NAMES = {"certified", "certificado", "done", "completado", "cerrado"}


def _is_completed(issue, state_map: dict) -> bool:
    state = state_map.get(issue.state_id)
    if not state:
        return False
    return (
        (state.group or "").lower() in COMPLETED_STATE_GROUPS
        or (state.name or "").lower() in COMPLETED_STATE_NAMES
    )


def _extract_labels(issue) -> list[str]:
    """Devuelve lista de nombres de etiquetas de un issue."""
    raw = issue.labels or []
    names = []
    for label in raw:
        if isinstance(label, dict):
            name = label.get("name") or label.get("label", "")
            if name:
                names.append(name.strip().upper())
        elif isinstance(label, str) and label.strip():
            names.append(label.strip().upper())
    return names or ["SIN ETIQUETA"]


class AchievementsService:
    def __init__(self, db: Client):
        self.db = db
        self.issue_repo = ProjectIssueRepository(db)
        self.state_repo = ProjectStateRepository(db)
        self.module_repo = ProjectModuleRepository(db)
        self.log_repo = AchievementsLogRepository(db)

    # ─────────────────────────────────────────────────────────────
    # HU-2.1  Generar y persistir snapshot
    # ─────────────────────────────────────────────────────────────
    async def generate_snapshot(self) -> dict:
        """
        Agrega el estado actual de logros y guarda un documento en /achievements_log.
        Llamado automáticamente al final de cada sync exitoso.
        """
        logger.info("📸 [ACHIEVEMENTS] Generando snapshot de logros...")

        issues = self.issue_repo.get_all()
        states = self.state_repo.get_all()
        state_map = {s.id: s for s in states}

        by_label: dict[str, dict] = {}
        total_completed = 0

        # Ciclo activo: tomamos el cycle_name del issue más reciente que tenga uno
        active_cycle_name = None
        active_cycle_id = None

        for issue in issues:
            if not active_cycle_name and issue.cycle_name:
                active_cycle_name = issue.cycle_name
                active_cycle_id = issue.cycle_id

            completed = _is_completed(issue, state_map)
            if completed:
                total_completed += 1

            for label in _extract_labels(issue):
                if label not in by_label:
                    by_label[label] = {"completed": 0, "total": 0, "progress": 0.0}
                by_label[label]["total"] += 1
                if completed:
                    by_label[label]["completed"] += 1

        # Calcular porcentaje por etiqueta
        for label_data in by_label.values():
            t = label_data["total"]
            label_data["progress"] = round(label_data["completed"] / t * 100, 1) if t > 0 else 0.0

        total = len(issues)
        overall_progress = round(total_completed / total * 100, 1) if total > 0 else 0.0

        # Velocidad: diferencia respecto al snapshot anterior
        previous = self.log_repo.get_latest(limit=1)
        prev_completed = previous[0].get("total_completed", 0) if previous else 0
        velocity = total_completed - prev_completed

        snapshot = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "cycle_id": active_cycle_id,
            "cycle_name": active_cycle_name or "Sin ciclo activo",
            "total_issues": total,
            "total_completed": total_completed,
            "overall_progress": overall_progress,
            "by_label": by_label,
            "velocity": velocity,
            "delta_from_last": velocity,
        }

        doc_id = self.log_repo.save_snapshot(snapshot)
        logger.info(f"✅ [ACHIEVEMENTS] Snapshot guardado: {doc_id} ({total_completed}/{total} completadas)")
        return snapshot

    # ─────────────────────────────────────────────────────────────
    # HU-2.2  Calcular resumen por horizontes temporales
    # ─────────────────────────────────────────────────────────────
    async def get_summary(self, regenerate_narrative: bool = False) -> dict:
        """
        Lee el historial de snapshots y calcula los 3 horizontes.
        Usa narrativa cacheada si existe y no se pide regenerar.
        """
        snapshots = self.log_repo.get_latest(limit=20)

        if not snapshots:
            return {"message": "Sin datos aún. Ejecuta una sincronización primero."}

        latest = snapshots[0]

        # ── Corto plazo: último snapshot (ciclo actual) ──────────
        short_term = {
            "cycle_name": latest.get("cycle_name", "Ciclo actual"),
            "total_completed": latest.get("total_completed", 0),
            "total_issues": latest.get("total_issues", 0),
            "overall_progress": latest.get("overall_progress", 0),
            "velocity": latest.get("velocity", 0),
            "by_label": latest.get("by_label", {}),
            "top_labels": _top_labels(latest.get("by_label", {}), n=3),
        }

        # ── Mediano plazo: tendencia de últimos 5 snapshots ──────
        recent_5 = snapshots[:5]
        velocities = [s.get("velocity", 0) for s in recent_5]
        avg_velocity = round(sum(velocities) / len(velocities), 1) if velocities else 0
        pending = latest.get("total_issues", 0) - latest.get("total_completed", 0)
        cycles_to_finish = round(pending / avg_velocity, 1) if avg_velocity > 0 else None
        trend = _calculate_trend(velocities)

        medium_term = {
            "avg_velocity": avg_velocity,
            "trend": trend,
            "cycles_to_completion": cycles_to_finish,
            "snapshots_analyzed": len(recent_5),
            "by_label": _aggregate_label_trend(recent_5),
        }

        # ── Largo plazo: todo el historial ───────────────────────
        all_snapshots = self.log_repo.get_all()
        long_term = {
            "total_snapshots": len(all_snapshots),
            "overall_progress": latest.get("overall_progress", 0),
            "most_advanced_label": _most_advanced_label(latest.get("by_label", {})),
            "needs_attention_label": _needs_attention_label(latest.get("by_label", {})),
            "by_label": latest.get("by_label", {}),
            "history_velocity": _history_velocity(all_snapshots),
        }

        # ── Narrativa Claude ─────────────────────────────────────
        narrative = None
        if not regenerate_narrative:
            narrative = self.log_repo.get_cached_narrative()

        if narrative is None:
            narrative = await self._build_narrative(short_term, medium_term, long_term)
            self.log_repo.save_narrative(narrative)

        return {
            "short_term": short_term,
            "medium_term": medium_term,
            "long_term": long_term,
            "narrative": narrative,
            "last_snapshot": latest.get("timestamp"),
        }

    # ─────────────────────────────────────────────────────────────
    # HU-2.3  Generar narrativa con Claude API
    # ─────────────────────────────────────────────────────────────
    async def _build_narrative(self, short: dict, medium: dict, long: dict) -> dict:
        """Llama a Gemini Flash para generar 3 párrafos narrativos en español."""
        from app.core.config import settings

        if not settings.GEMINI_API_KEY:
            logger.warning("⚠️ GEMINI_API_KEY no configurada. Usando narrativa por defecto.")
            return _default_narrative(short, medium, long)

        try:
            import certifi, os as _os
            _os.environ['SSL_CERT_FILE'] = certifi.where()  # corrige SSL_CERT_FILE inválido del sistema
            from google import genai
            client = genai.Client(api_key=settings.GEMINI_API_KEY)

            prompt = _build_prompt(short, medium, long)
            response = client.models.generate_content(
                model="gemini-2.0-flash",
                contents=prompt,
            )
            raw_text = response.text.strip()
            return _parse_narrative_response(raw_text, short, medium, long)

        except Exception as e:
            logger.error(f"❌ [ACHIEVEMENTS] Error generando narrativa con Gemini: {e}")
            return _default_narrative(short, medium, long)


# ─────────────────────────────────────────────────────────────────
# Funciones auxiliares puras
# ─────────────────────────────────────────────────────────────────

def _top_labels(by_label: dict, n: int = 3) -> list[dict]:
    sorted_labels = sorted(
        [{"label": k, **v} for k, v in by_label.items()],
        key=lambda x: x.get("completed", 0),
        reverse=True,
    )
    return sorted_labels[:n]


def _calculate_trend(velocities: list[float]) -> str:
    if len(velocities) < 2:
        return "estable"
    delta = velocities[0] - velocities[-1]
    if delta > 2:
        return "ascendente"
    if delta < -2:
        return "descendente"
    return "estable"


def _aggregate_label_trend(snapshots: list[dict]) -> dict:
    """Progreso promedio por etiqueta en los últimos N snapshots."""
    label_totals: dict[str, list[float]] = {}
    for snap in snapshots:
        for label, data in snap.get("by_label", {}).items():
            label_totals.setdefault(label, []).append(data.get("progress", 0))
    return {
        label: round(sum(vals) / len(vals), 1)
        for label, vals in label_totals.items()
    }


def _most_advanced_label(by_label: dict) -> Optional[str]:
    if not by_label:
        return None
    return max(by_label, key=lambda k: by_label[k].get("progress", 0))


def _needs_attention_label(by_label: dict) -> Optional[str]:
    """Etiqueta con más tareas pendientes (total - completed)."""
    if not by_label:
        return None
    return max(
        by_label,
        key=lambda k: by_label[k].get("total", 0) - by_label[k].get("completed", 0),
    )


def _history_velocity(snapshots: list[dict]) -> dict:
    if not snapshots:
        return {}
    velocities = [s.get("velocity", 0) for s in snapshots]
    return {
        "max": max(velocities),
        "min": min(velocities),
        "average": round(sum(velocities) / len(velocities), 1),
        "total_cycles": len(snapshots),
    }


def _build_prompt(short: dict, medium: dict, long: dict) -> str:
    top = ", ".join(
        f"{l['label']} ({l.get('completed', 0)}/{l.get('total', 0)} tareas)"
        for l in short.get("top_labels", [])
    )
    return f"""Eres el asistente de gestión del proyecto de la Alcaldía de Medellín.
Genera un reporte de logros en español, breve y directo, con exactamente 3 párrafos separados por la etiqueta [SECTION].

Datos del proyecto:
- Ciclo actual: {short.get('cycle_name')}
- Tareas completadas este ciclo: {short.get('total_completed')} de {short.get('total_issues')} ({short.get('overall_progress')}%)
- Velocidad (delta vs ciclo anterior): {short.get('velocity'):+d} tareas
- Áreas con más avance: {top or 'N/A'}
- Tendencia de velocidad: {medium.get('trend')}
- Velocidad promedio últimos ciclos: {medium.get('avg_velocity')} tareas/ciclo
- Ciclos estimados para completar: {medium.get('cycles_to_completion') or 'Indeterminado'}
- Progreso global histórico: {long.get('overall_progress')}%
- Área más avanzada: {long.get('most_advanced_label') or 'N/A'}
- Área que necesita atención: {long.get('needs_attention_label') or 'N/A'}

Estructura requerida (usa exactamente estas etiquetas):
[CORTO_PLAZO] Un párrafo sobre los logros del ciclo actual.
[SECTION]
[MEDIANO_PLAZO] Un párrafo sobre tendencias y proyección para los próximos ciclos.
[SECTION]
[LARGO_PLAZO] Un párrafo sobre el avance histórico general del proyecto.

Tono: profesional e institucional. Máximo 60 palabras por párrafo."""


def _parse_narrative_response(text: str, short: dict, medium: dict, long: dict) -> dict:
    sections = text.split("[SECTION]")
    def extract(tag: str, section: str) -> str:
        return section.replace(f"[{tag}]", "").strip()

    try:
        return {
            "short_term": extract("CORTO_PLAZO", sections[0]) if len(sections) > 0 else "",
            "medium_term": extract("MEDIANO_PLAZO", sections[1]) if len(sections) > 1 else "",
            "long_term": extract("LARGO_PLAZO", sections[2]) if len(sections) > 2 else "",
        }
    except Exception:
        return _default_narrative(short, medium, long)


def _default_narrative(short: dict, medium: dict, long: dict) -> dict:
    top = short.get("top_labels", [])
    top_str = ", ".join(l["label"] for l in top) if top else "las áreas principales"
    return {
        "short_term": (
            f"En el ciclo '{short.get('cycle_name')}' se completaron "
            f"{short.get('total_completed')} de {short.get('total_issues')} tareas "
            f"({short.get('overall_progress')}% de avance). "
            f"Las áreas con mayor cierre fueron: {top_str}."
        ),
        "medium_term": (
            f"La tendencia de velocidad es {medium.get('trend')} con un promedio de "
            f"{medium.get('avg_velocity')} tareas por ciclo. "
            + (
                f"A este ritmo, se estima completar el proyecto en {medium.get('cycles_to_completion')} ciclos."
                if medium.get("cycles_to_completion")
                else "Se requiere mantener o incrementar la velocidad actual."
            )
        ),
        "long_term": (
            f"El proyecto registra un avance histórico del {long.get('overall_progress')}%. "
            f"El área con mayor progreso es '{long.get('most_advanced_label') or 'N/A'}' "
            f"y '{long.get('needs_attention_label') or 'N/A'}' requiere mayor atención."
        ),
    }
