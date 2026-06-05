import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Target, TrendingUp, TrendingDown, Minus, ChevronRight } from 'lucide-react';
import { planeService, AchievementsSummary, LabelItem } from '../../api/plane';

const LABEL_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#06b6d4', '#f97316', '#84cc16', '#ec4899', '#6366f1',
];

function labelColor(index: number) {
  return LABEL_COLORS[index % LABEL_COLORS.length];
}

interface LabelAchievementsProps {
  availableLabels: LabelItem[];
  selectedLabel: string | null;
  onSelectLabel: (label: string | null) => void;
}

const LabelAchievements: React.FC<LabelAchievementsProps> = ({
  availableLabels,
  selectedLabel,
  onSelectLabel,
}) => {
  const [summary, setSummary] = useState<AchievementsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSummary = useCallback(async () => {
    try {
      const data = await planeService.getAchievements();
      setSummary(data);
    } catch {
      // sin datos aún — falla silenciosa
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  if (loading || !summary) return null;

  const shortByLabel = summary.short_term.by_label;
  const longByLabel = summary.long_term.by_label;

  // Ordenar etiquetas disponibles por progreso desc
  const sortedLabels = [...availableLabels].sort((a, b) => {
    const pa = shortByLabel[a.name.toUpperCase()]?.progress ?? 0;
    const pb = shortByLabel[b.name.toUpperCase()]?.progress ?? 0;
    return pb - pa;
  });

  const selected = selectedLabel
    ? sortedLabels.find(l => l.name === selectedLabel)
    : null;

  // ── Detalle de etiqueta seleccionada ──────────────────────────────────────
  if (selected) {
    const key = selected.name.toUpperCase();
    const short = shortByLabel[key];
    const hist  = longByLabel[key];

    const shortPct = short?.progress ?? 0;
    const histPct  = hist?.progress  ?? 0;
    const delta = shortPct - histPct;
    const TrendIcon = delta > 2 ? TrendingUp : delta < -2 ? TrendingDown : Minus;
    const trendColor = delta > 2 ? 'text-emerald-400' : delta < -2 ? 'text-red-400' : 'text-amber-400';

    return (
      <motion.div
        key="selected"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-sm"
      >
        <div className="flex items-start justify-between gap-4">
          {/* Left — info */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ backgroundColor: selected.color || '#3b82f6' }}
            />
            <div>
              <p className="text-[10px] font-black text-white/40 uppercase tracking-widest">Logros — Etiqueta activa</p>
              <h3 className="text-xl font-black text-white uppercase tracking-tight">{selected.name}</h3>
            </div>
          </div>

          {/* Right — KPIs */}
          <div className="flex items-center gap-6 flex-shrink-0">
            <div className="text-center">
              <p className="text-2xl font-black text-white">{shortPct.toFixed(0)}%</p>
              <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Ciclo actual</p>
            </div>
            {hist && (
              <div className="text-center">
                <p className="text-2xl font-black text-white/60">{histPct.toFixed(0)}%</p>
                <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Histórico</p>
              </div>
            )}
            <div className="flex flex-col items-center gap-1">
              <TrendIcon size={18} className={trendColor} />
              <p className={`text-[9px] font-bold uppercase tracking-widest ${trendColor}`}>
                {delta > 0 ? `+${delta.toFixed(0)}%` : `${delta.toFixed(0)}%`}
              </p>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4 space-y-2">
          <div className="flex justify-between text-[10px] font-bold text-white/50">
            <span>Completadas: {short?.completed ?? 0} de {short?.total ?? 0}</span>
            <span>{short?.total ? short.total - short.completed : 0} pendientes</span>
          </div>
          <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${shortPct}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
              className="h-full rounded-full"
              style={{ backgroundColor: selected.color || '#3b82f6' }}
            />
          </div>
          {hist && (
            <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${histPct}%` }}
                transition={{ duration: 1, ease: 'easeOut', delay: 0.3 }}
                className="h-full rounded-full bg-white/20"
              />
            </div>
          )}
          {hist && (
            <p className="text-[9px] text-white/30 font-bold">
              ▲ barra superior = ciclo actual &nbsp;·&nbsp; ▲ barra inferior = promedio histórico
            </p>
          )}
        </div>
      </motion.div>
    );
  }

  // ── Vista general: tarjetas por etiqueta ─────────────────────────────────
  if (sortedLabels.length === 0) return null;

  return (
    <motion.div
      key="overview"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3"
    >
      <div className="flex items-center gap-2 px-1">
        <Trophy size={12} className="text-amber-400" />
        <span className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em]">
          Logros por etiqueta — ciclo actual
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {sortedLabels.map((label, idx) => {
          const key = label.name.toUpperCase();
          const short = shortByLabel[key];
          if (!short) return null;

          const color = label.color || labelColor(idx);
          const pct = short.progress;

          return (
            <motion.button
              key={label.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              onClick={() => onSelectLabel(label.name)}
              className="group text-left bg-white/5 hover:bg-white/10 border border-white/5 hover:border-white/20 rounded-xl p-3 transition-all"
            >
              <div className="flex justify-between items-start mb-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-[9px] font-black text-white/60 uppercase tracking-widest truncate max-w-[80px]">
                    {label.name}
                  </span>
                </div>
                <ChevronRight size={10} className="text-white/20 group-hover:text-white/60 transition-colors mt-0.5" />
              </div>

              <p className="text-xl font-black text-white mb-2">{pct.toFixed(0)}%</p>

              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 + idx * 0.04 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: color }}
                />
              </div>

              <p className="text-[9px] font-bold text-white/30 mt-1.5">
                {short.completed}/{short.total} tareas
              </p>
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
};

export default LabelAchievements;
