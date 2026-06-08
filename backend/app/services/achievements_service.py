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
        modules = self.module_repo.get_all()

        state_map = {s.id: s for s in states}
        module_map = {m.id: m for m in modules}

        by_label: dict[str, dict] = {}
        by_module: dict[str, dict] = {}
        completed_sample: list[str] = []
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
                if len(completed_sample) < 12 and issue.name:
                    completed_sample.append(issue.name.strip())

            for label in _extract_labels(issue):
                if label not in by_label:
                    by_label[label] = {"completed": 0, "total": 0, "progress": 0.0}
                by_label[label]["total"] += 1
                if completed:
                    by_label[label]["completed"] += 1

            # Agrupación por módulo
            for mid in (issue.module_ids or []):
                mod = module_map.get(mid)
                mod_name = (mod.name if mod else mid).strip() if (mod.name if mod else mid) else mid
                if mod_name not in by_module:
                    by_module[mod_name] = {"completed": 0, "total": 0, "progress": 0.0}
                by_module[mod_name]["total"] += 1
                if completed:
                    by_module[mod_name]["completed"] += 1

        # Calcular porcentaje por etiqueta y por módulo
        for d in list(by_label.values()) + list(by_module.values()):
            t = d["total"]
            d["progress"] = round(d["completed"] / t * 100, 1) if t > 0 else 0.0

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
            "by_module": by_module,
            "completed_sample": completed_sample,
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
            "by_module": latest.get("by_module", {}),
            "completed_sample": latest.get("completed_sample", []),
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
    # Etiquetas ordenadas por mayor completitud
    by_label_lines = "\n".join(
        f"  • Etiqueta '{label}': {data.get('completed', 0)}/{data.get('total', 0)} completadas ({data.get('progress', 0):.0f}%)"
        for label, data in sorted(
            short.get("by_label", {}).items(),
            key=lambda x: x[1].get("completed", 0),
            reverse=True,
        )
    ) or "  • Sin etiquetas registradas"

    # Módulos ordenados por mayor completitud
    by_module = short.get("by_module", {})
    by_module_lines = "\n".join(
        f"  • Módulo '{mod}': {data.get('completed', 0)}/{data.get('total', 0)} completadas ({data.get('progress', 0):.0f}%)"
        for mod, data in sorted(
            by_module.items(),
            key=lambda x: x[1].get("completed", 0),
            reverse=True,
        )
    ) or "  • Sin módulos registrados"

    # Muestra de tareas completadas reales
    completed_sample = short.get("completed_sample", [])
    sample_lines = (
        "\n".join(f"  · {name}" for name in completed_sample[:10])
        if completed_sample
        else "  · (sin muestra disponible — ejecuta un sync para obtenerla)"
    )

    cycle_name = short.get("cycle_name", "Ciclo actual")
    most_advanced = long.get("most_advanced_label") or "N/A"
    needs_attention = long.get("needs_attention_label") or "N/A"
    cycles_left = medium.get("cycles_to_completion")
    cycles_left_text = f"{cycles_left} ciclos al ritmo actual" if cycles_left else "indeterminado (requiere aumentar velocidad)"

    return f"""Eres el analista de inteligencia institucional del GJD Monitor — plataforma de seguimiento del proyecto Gestión Jurídica Digital de la Alcaldía de Medellín.

Tu tarea: redactar un reporte de logros NATURAL, CONCRETO y ENRIQUECIDO en español, dirigido a directivos y líderes de la Alcaldía. El reporte debe leer como una síntesis ejecutiva, no como una lista genérica.

---
CONTEXTO CLAVE:
- "Ciclo" = sprint de trabajo en Plane.so donde se agrupan y cierran tareas del equipo.
- El ciclo "{cycle_name}" comprende las tareas activas del período actual.
- Las "etiquetas" clasifican cada tarea por tipo de actividad (p.ej. SISTEMATIZACIÓN, JURÍDICO, DESARROLLO, LEVANTAMIENTO, etc.).
- Los "módulos" agrupan tareas por componente funcional del proyecto (p.ej. nombre de un sistema, proceso o área de trabajo específica).

---
DATOS DEL CICLO ACTUAL — "{cycle_name}":
- Tareas completadas: {short.get('total_completed')} de {short.get('total_issues')} ({short.get('overall_progress')}% de avance general)
- Velocidad: {short.get('velocity'):+d} tareas respecto al ciclo anterior

AVANCE POR ETIQUETA (tipo de actividad):
{by_label_lines}

AVANCE POR MÓDULO (componente del proyecto):
{by_module_lines}

MUESTRA REAL DE TAREAS COMPLETADAS EN ESTE CICLO:
{sample_lines}

---
DATOS DE TENDENCIA (últimos {medium.get('snapshots_analyzed', 5)} ciclos):
- Tendencia: {medium.get('trend')} | Velocidad promedio: {medium.get('avg_velocity')} tareas/ciclo
- Proyección de cierre: {cycles_left_text}

DATOS HISTÓRICOS (todos los ciclos):
- Avance acumulado total: {long.get('overall_progress')}%
- Módulo/etiqueta más avanzada: {most_advanced}
- Módulo/etiqueta que necesita atención: {needs_attention}

---
INSTRUCCIONES DE REDACCIÓN:
1. USA los nombres reales de etiquetas y módulos — nunca genéricos como "área A" o "Módulo X".
2. INTERPRETA el significado de cada etiqueta:
   - Si hay etiquetas de tipo SISTEMATIZACIÓN o LEVANTAMIENTO → habla de información recopilada, documentada o digitalizada.
   - Si hay JURÍDICO, TRÁMITES, CERTIFICACIÓN, PROCESOS → habla de gestiones legales, trámites completados, actos certificados.
   - Si hay DESARROLLO, SOFTWARE, MÓDULO, FUNCIONALIDAD → habla de componentes de software construidos o desplegados.
   - Si hay GESTIÓN, COORDINACIÓN, SEGUIMIENTO → habla de procesos administrados, reuniones cerradas, acciones ejecutadas.
3. CORTO_PLAZO: redacta LO QUE SE LOGRÓ en "{cycle_name}" — qué se construyó, qué se gestionó, qué información se levantó, cuál módulo lideró. Máximo 5 ítems.
4. MEDIANO_PLAZO: proyecta QUÉ SE ESPERA en los próximos 2–3 ciclos. Menciona la tendencia, el tiempo estimado de cierre y qué módulos o áreas impulsarán el avance. Máximo 4 ítems.
5. LARGO_PLAZO: sintetiza el AVANCE ACUMULADO — qué representa el porcentaje logrado, qué módulo/etiqueta lidera históricamente, qué reto queda abierto. Máximo 4 ítems.
6. Cada ítem: máximo 28 palabras, frases completas con sujeto y verbo concreto.
7. PROHIBIDO usar frases vacías como "se realizaron diversas gestiones", "se avanzó en múltiples áreas" o "el equipo trabajó". Cada ítem debe decir QUÉ ESPECÍFICAMENTE.
8. Tono: institucional, tercera persona plural (ej: "Se completaron...", "El equipo consolidó...", "Se sistematizó...", "Se construyó...").

Responde EXACTAMENTE con este formato — sin texto adicional antes ni después:

[CORTO_PLAZO]
• ítem 1
• ítem 2
• ítem 3
• ítem 4
• ítem 5
[SECTION]
[MEDIANO_PLAZO]
• ítem 1
• ítem 2
• ítem 3
• ítem 4
[SECTION]
[LARGO_PLAZO]
• ítem 1
• ítem 2
• ítem 3
• ítem 4"""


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
    top_labels = [l["label"] for l in top] if top else []
    cycle = short.get("cycle_name", "Ciclo actual")
    completed = short.get("total_completed", 0)
    total = short.get("total_issues", 0)
    progress = short.get("overall_progress", 0)
    velocity = short.get("velocity", 0)
    trend = medium.get("trend", "estable")
    avg_vel = medium.get("avg_velocity", 0)
    cycles_to_finish = medium.get("cycles_to_completion")
    hist_progress = long.get("overall_progress", 0)
    most_advanced = long.get("most_advanced_label") or "N/A"
    needs_attention = long.get("needs_attention_label") or "N/A"

    # Módulos con mayor avance para mencionar nominalmente
    by_module = short.get("by_module", {})
    top_modules = sorted(by_module.items(), key=lambda x: x[1].get("completed", 0), reverse=True)[:2]
    top_module_names = [m for m, _ in top_modules]

    short_bullets = [
        f"En el ciclo '{cycle}' se cerraron {completed} de {total} tareas, alcanzando un {progress}% de avance general",
        f"La velocidad de cierre registró {'+' if velocity >= 0 else ''}{velocity} tareas respecto al ciclo anterior",
    ]
    if top_module_names:
        short_bullets.append(
            f"Los módulos con mayor avance en este ciclo fueron: {', '.join(f'\"{m}\"' for m in top_module_names)}"
        )
    if top_labels:
        short_bullets.append(
            f"Las etiquetas con mayor número de cierres fueron: {', '.join(top_labels)}"
        )
    short_bullets.append(
        f"Se completaron gestiones de sistematización, levantamiento de información y seguimiento operativo del proyecto"
    )

    medium_bullets = [
        f"La tendencia operativa del proyecto es {trend}, con una velocidad promedio de {avg_vel} tareas por ciclo",
        f"Al ritmo actual se proyecta cerrar el proyecto en {cycles_to_finish} ciclos" if cycles_to_finish
        else "Se requiere aumentar la velocidad de cierre para determinar una fecha concreta de finalización",
        f"Los módulos con continuidad operativa estable mantienen el ritmo de entrega comprometido",
        f"Se recomienda reforzar el módulo o área '{needs_attention}', que concentra la mayor carga pendiente",
    ]

    long_bullets = [
        f"El proyecto acumula un avance histórico del {hist_progress}% sobre el total de tareas registradas en Plane.so",
        f"Se han completado múltiples ciclos de trabajo con trazabilidad sistemática en el GJD Monitor",
        f"La etiqueta o módulo '{most_advanced}' lidera el progreso acumulado del proyecto",
        f"El área '{needs_attention}' concentra la mayor cantidad de tareas pendientes y define el ritmo de cierre",
    ]

    return {
        "short_term": "\n".join(f"• {b}" for b in short_bullets),
        "medium_term": "\n".join(f"• {b}" for b in medium_bullets),
        "long_term": "\n".join(f"• {b}" for b in long_bullets),
    }
