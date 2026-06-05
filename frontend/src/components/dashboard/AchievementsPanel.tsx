import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, TrendingUp, TrendingDown, Minus, RefreshCw,
  Target, Clock, BarChart3, Sparkles, ChevronRight,
} from 'lucide-react';
import { planeService, AchievementsSummary } from '../../api/plane';
import { useCollection } from '../../hooks/useFirestore';

// ── Helpers ───────────────────────────────────────────────────────────────────

const HORIZON_TABS = [
  { key: 'short',  label: 'Corto Plazo',  icon: Target,    description: 'Ciclo actual' },
  { key: 'medium', label: 'Mediano Plazo', icon: BarChart3,  description: 'Tendencia' },
  { key: 'long',   label: 'Largo Plazo',   icon: Trophy,    description: 'Histórico' },
] as const;

type HorizonKey = typeof HORIZON_TABS[number]['key'];

const TREND_CONFIG = {
  ascendente:  { icon: TrendingUp,   color: 'text-emerald-600', bg: 'bg-emerald-50',  label: 'Ascendente' },
  descendente: { icon: TrendingDown, color: 'text-red-500',     bg: 'bg-red-50',      label: 'Descendente' },
  estable:     { icon: Minus,        color: 'text-amber-600',   bg: 'bg-amber-50',    label: 'Estable' },
};

const LABEL_COLORS = [
  '#003366', '#0ea5e9', '#6366f1', '#10b981', '#f59e0b',
  '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316',
];

function getLabelColor(index: number) {
  return LABEL_COLORS[index % LABEL_COLORS.length];
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

const Skeleton: React.FC = () => (
  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-pulse space-y-6">
    <div className="flex justify-between items-center">
      <div className="h-4 w-40 bg-slate-100 rounded" />
      <div className="h-8 w-28 bg-slate-100 rounded-xl" />
    </div>
    <div className="flex gap-2">
      {[1, 2, 3].map(i => <div key={i} className="h-9 flex-1 bg-slate-100 rounded-xl" />)}
    </div>
    <div className="space-y-3">
      <div className="h-4 w-full bg-slate-100 rounded" />
      <div className="h-4 w-5/6 bg-slate-100 rounded" />
      <div className="h-4 w-4/6 bg-slate-100 rounded" />
    </div>
    <div className="grid grid-cols-3 gap-3">
      {[1, 2, 3].map(i => <div key={i} className="h-16 bg-slate-50 rounded-xl" />)}
    </div>
  </div>
);

// ── Label Progress Bar ────────────────────────────────────────────────────────

const LabelBar: React.FC<{
  label: string; completed: number; total: number; progress: number; color: string; delay: number;
}> = ({ label, completed, total, progress, color, delay }) => (
  <div className="space-y-1.5 group">
    <div className="flex justify-between items-end">
      <div className="flex items-center gap-1.5">
        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs font-bold text-slate-700 uppercase tracking-tight truncate max-w-[120px]">
          {label}
        </span>
      </div>
      <div className="text-right flex-shrink-0 ml-2">
        <span className="text-sm font-black text-slate-900">{progress.toFixed(0)}%</span>
        <span className="text-[10px] font-semibold text-slate-400 ml-1">
          ({completed}/{total})
        </span>
      </div>
    </div>
    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${progress}%` }}
        transition={{ duration: 1, ease: 'easeOut', delay }}
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
      />
    </div>
  </div>
);

// ── Narrative Block ───────────────────────────────────────────────────────────

const NarrativeBlock: React.FC<{ text: string }> = ({ text }) => (
  <div className="bg-gradient-to-br from-slate-50 to-blue-50/30 rounded-xl p-4 border border-slate-100">
    <div className="flex gap-2 items-start">
      <Sparkles size={14} className="text-medellin-blue mt-0.5 flex-shrink-0" />
      <p className="text-sm text-slate-600 leading-relaxed italic">{text}</p>
    </div>
  </div>
);

// ── KPI Card ──────────────────────────────────────────────────────────────────

const KpiCard: React.FC<{ label: string; value: string | number; sub?: string; highlight?: boolean }> = ({
  label, value, sub, highlight,
}) => (
  <div className={`rounded-xl p-3 text-center border ${highlight ? 'bg-blue-50 border-blue-100' : 'bg-slate-50 border-slate-100'}`}>
    <p className={`text-xl font-black ${highlight ? 'text-medellin-blue' : 'text-slate-800'}`}>{value}</p>
    {sub && <p className="text-[10px] font-bold text-slate-400 mt-0.5">{sub}</p>}
    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">{label}</p>
  </div>
);

// ── Main Component ────────────────────────────────────────────────────────────

interface AchievementsPanelProps {
  onSyncCompleted?: () => void;
}

const AchievementsPanel: React.FC<AchievementsPanelProps> = ({ onSyncCompleted }) => {
  const [data, setData] = useState<AchievementsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<HorizonKey>('short');
  const [lastSnapshotCount, setLastSnapshotCount] = useState(0);

  // Listener Firestore en tiempo real — detecta nuevos snapshots tras sync
  const { data: firestoreSnapshots } = useCollection('achievements_log');

  const fetchAchievements = useCallback(async (regenerate = false) => {
    try {
      const summary = await planeService.getAchievements(regenerate);
      setData(summary);
    } catch (e) {
      console.error('Error cargando logros:', e);
    } finally {
      setLoading(false);
      setRegenerating(false);
    }
  }, []);

  // Carga inicial
  useEffect(() => {
    fetchAchievements();
  }, [fetchAchievements]);

  // Re-fetch cuando Firestore detecta un nuevo snapshot (post-sync)
  useEffect(() => {
    if (firestoreSnapshots.length > 0 && firestoreSnapshots.length !== lastSnapshotCount) {
      setLastSnapshotCount(firestoreSnapshots.length);
      if (lastSnapshotCount > 0) {
        // No es la carga inicial — hay un nuevo snapshot real
        fetchAchievements();
        onSyncCompleted?.();
      }
    }
  }, [firestoreSnapshots, lastSnapshotCount, fetchAchievements, onSyncCompleted]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    await fetchAchievements(true);
  };

  if (loading) return <Skeleton />;
  if (!data) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center h-48 text-slate-300 space-y-2">
        <Trophy size={36} strokeWidth={1} />
        <p className="text-xs font-black uppercase tracking-widest">Sin datos aún — ejecuta una sincronización</p>
      </div>
    );
  }

  const { short_term, medium_term, long_term, narrative, last_snapshot } = data;
  const trend = TREND_CONFIG[medium_term.trend] ?? TREND_CONFIG.estable;
  const TrendIcon = trend.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 pt-5 pb-4 flex justify-between items-start border-b border-slate-100">
        <div>
          <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
            <Trophy size={13} className="text-medellin-blue" />
            Logros del Proyecto
          </h3>
          {last_snapshot && (
            <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
              <Clock size={9} />
              Snapshot: {new Date(last_snapshot).toLocaleString('es-CO')}
            </p>
          )}
        </div>
        <button
          onClick={handleRegenerate}
          disabled={regenerating}
          className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 hover:text-medellin-blue px-2.5 py-1.5 rounded-lg hover:bg-blue-50 transition-all disabled:opacity-40 border border-slate-100 hover:border-blue-100"
        >
          <Sparkles size={11} className={regenerating ? 'animate-pulse' : ''} />
          {regenerating ? 'Generando...' : 'Narrativa IA'}
        </button>
      </div>

      {/* Tabs */}
      <div className="px-6 pt-4 flex gap-2">
        {HORIZON_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex flex-col items-center py-2 px-1 rounded-xl text-center transition-all border ${
                isActive
                  ? 'bg-medellin-blue text-white border-medellin-blue shadow-sm'
                  : 'bg-slate-50 text-slate-500 border-slate-100 hover:border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon size={13} className="mb-0.5" />
              <span className="text-[10px] font-black uppercase tracking-wider leading-tight">{tab.label}</span>
              <span className={`text-[9px] font-semibold ${isActive ? 'text-white/70' : 'text-slate-400'}`}>
                {tab.description}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="px-6 pb-6 pt-4">
        <AnimatePresence mode="wait">

          {/* ── CORTO PLAZO ─────────────────────────────────────── */}
          {activeTab === 'short' && (
            <motion.div
              key="short"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-3">
                <KpiCard
                  label="Completadas"
                  value={short_term.total_completed}
                  sub={`de ${short_term.total_issues}`}
                  highlight
                />
                <KpiCard
                  label="Progreso"
                  value={`${short_term.overall_progress}%`}
                />
                <KpiCard
                  label="Velocidad"
                  value={`${short_term.velocity >= 0 ? '+' : ''}${short_term.velocity}`}
                  sub="vs ciclo anterior"
                />
              </div>

              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  Ciclo: {short_term.cycle_name}
                </p>
                <NarrativeBlock text={narrative.short_term} />
              </div>

              {/* Etiquetas con progreso */}
              {Object.keys(short_term.by_label).length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Por área / etiqueta
                  </p>
                  {Object.entries(short_term.by_label)
                    .sort((a, b) => b[1].progress - a[1].progress)
                    .map(([label, stats], i) => (
                      <LabelBar
                        key={label}
                        label={label}
                        completed={stats.completed}
                        total={stats.total}
                        progress={stats.progress}
                        color={getLabelColor(i)}
                        delay={0.1 + i * 0.06}
                      />
                    ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ── MEDIANO PLAZO ────────────────────────────────────── */}
          {activeTab === 'medium' && (
            <motion.div
              key="medium"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-3">
                <KpiCard
                  label="Vel. promedio"
                  value={medium_term.avg_velocity}
                  sub="tareas/ciclo"
                  highlight
                />
                <KpiCard
                  label="Ciclos estimados"
                  value={medium_term.cycles_to_completion ?? '—'}
                  sub="para completar"
                />
                <div className={`rounded-xl p-3 text-center border ${trend.bg} border-transparent`}>
                  <TrendIcon size={20} className={`${trend.color} mx-auto`} />
                  <p className={`text-[10px] font-black uppercase tracking-widest mt-1 ${trend.color}`}>
                    {trend.label}
                  </p>
                  <p className="text-[9px] text-slate-400 mt-0.5">Tendencia</p>
                </div>
              </div>

              <NarrativeBlock text={narrative.medium_term} />

              {/* Progreso promedio por etiqueta */}
              {Object.keys(medium_term.by_label).length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Progreso promedio por área (últimos {medium_term.snapshots_analyzed} ciclos)
                  </p>
                  {Object.entries(medium_term.by_label)
                    .sort((a, b) => b[1] - a[1])
                    .map(([label, avgProgress], i) => (
                      <div key={label} className="space-y-1 group">
                        <div className="flex justify-between">
                          <div className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getLabelColor(i) }} />
                            <span className="text-xs font-bold text-slate-700 uppercase tracking-tight">{label}</span>
                          </div>
                          <span className="text-sm font-black text-slate-900">{avgProgress.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${avgProgress}%` }}
                            transition={{ duration: 1, ease: 'easeOut', delay: 0.1 + i * 0.05 }}
                            className="h-full rounded-full"
                            style={{ backgroundColor: getLabelColor(i) }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ── LARGO PLAZO ──────────────────────────────────────── */}
          {activeTab === 'long' && (
            <motion.div
              key="long"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-3">
                <KpiCard
                  label="Avance global"
                  value={`${long_term.overall_progress}%`}
                  highlight
                />
                <KpiCard
                  label="Ciclos registrados"
                  value={long_term.total_snapshots}
                />
                <KpiCard
                  label="Vel. promedio hist."
                  value={long_term.history_velocity?.average ?? '—'}
                  sub="tareas/ciclo"
                />
              </div>

              {/* Destacados */}
              <div className="grid grid-cols-2 gap-2">
                {long_term.most_advanced_label && (
                  <div className="rounded-xl p-3 bg-emerald-50 border border-emerald-100">
                    <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">
                      Más avanzada
                    </p>
                    <p className="text-sm font-black text-emerald-800 mt-0.5 truncate">
                      {long_term.most_advanced_label}
                    </p>
                  </div>
                )}
                {long_term.needs_attention_label && (
                  <div className="rounded-xl p-3 bg-amber-50 border border-amber-100">
                    <p className="text-[9px] font-black text-amber-600 uppercase tracking-widest">
                      Necesita atención
                    </p>
                    <p className="text-sm font-black text-amber-800 mt-0.5 truncate">
                      {long_term.needs_attention_label}
                    </p>
                  </div>
                )}
              </div>

              <NarrativeBlock text={narrative.long_term} />

              {/* Avance por etiqueta */}
              {Object.keys(long_term.by_label).length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Avance histórico por área
                  </p>
                  {Object.entries(long_term.by_label)
                    .sort((a, b) => b[1].progress - a[1].progress)
                    .map(([label, stats], i) => (
                      <LabelBar
                        key={label}
                        label={label}
                        completed={stats.completed}
                        total={stats.total}
                        progress={stats.progress}
                        color={getLabelColor(i)}
                        delay={0.1 + i * 0.06}
                      />
                    ))}
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </motion.div>
  );
};

export default AchievementsPanel;
