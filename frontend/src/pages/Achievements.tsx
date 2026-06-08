import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Target, BarChart3, RefreshCw, Sparkles, TrendingUp, TrendingDown,
  Minus, Clock, CheckCircle2, AlertCircle, ChevronRight, Zap, Star,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, RadarChart, PolarGrid,
  PolarAngleAxis, Radar,
} from 'recharts';
import { planeService, AchievementsSummary } from '../api/plane';
import { useCollection } from '../hooks/useFirestore';
import DashboardLayout from '../components/layout/DashboardLayout';

// ── Constantes ─────────────────────────────────────────────────────────────────

const PALETTE = [
  '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6',
  '#ef4444', '#06b6d4', '#f97316', '#84cc16',
  '#ec4899', '#6366f1', '#003366', '#a855f7',
];

const HORIZON_TABS = [
  { key: 'short',  label: 'Corto Plazo',  icon: Target,    desc: 'Ciclo actual · logros alcanzados' },
  { key: 'medium', label: 'Mediano Plazo', icon: BarChart3,  desc: 'Tendencias · lo que se proyecta' },
  { key: 'long',   label: 'Largo Plazo',   icon: Trophy,    desc: 'Historial · avance acumulado' },
] as const;

type HorizonKey = typeof HORIZON_TABS[number]['key'];

const TREND_MAP = {
  ascendente:  { icon: TrendingUp,   color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20', label: 'Ascendente' },
  descendente: { icon: TrendingDown, color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/20',         label: 'Descendente' },
  estable:     { icon: Minus,        color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/20',     label: 'Estable' },
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function parseBullets(text: string): string[] {
  if (!text) return [];
  return text
    .split('\n')
    .map(line => line.replace(/^[•\-\*\d\.]\s*/, '').trim())
    .filter(line => line.length > 4);
}

function palette(i: number) { return PALETTE[i % PALETTE.length]; }

// ── Sub-componentes ────────────────────────────────────────────────────────────

const KpiBlock: React.FC<{
  value: string | number; label: string; sub?: string; accent?: boolean;
}> = ({ value, label, sub, accent }) => (
  <div className={`rounded-2xl p-4 border ${accent ? 'bg-premium-blue/10 border-premium-blue/30' : 'bg-white/5 border-white/10'} flex flex-col items-center text-center`}>
    <p className={`text-3xl font-black ${accent ? 'text-premium-blue' : 'text-white'}`}>{value}</p>
    {sub && <p className="text-[10px] font-bold text-white/30 mt-0.5">{sub}</p>}
    <p className="text-[9px] font-black text-white/40 uppercase tracking-widest mt-1.5">{label}</p>
  </div>
);

const BulletList: React.FC<{ bullets: string[]; color?: string }> = ({ bullets, color = '#0ea5e9' }) => (
  <div className="space-y-2">
    {bullets.map((b, i) => (
      <motion.div
        key={i}
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: i * 0.07, duration: 0.4 }}
        className="flex items-start gap-3 group"
      >
        <div
          className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-[7px] group-hover:scale-125 transition-transform"
          style={{ backgroundColor: color }}
        />
        <p className="text-sm text-white/70 leading-relaxed">{b}</p>
      </motion.div>
    ))}
  </div>
);

const ProgressBar: React.FC<{
  label: string; completed: number; total: number; pct: number; color: string; delay?: number;
}> = ({ label, completed, total, pct, color, delay = 0 }) => (
  <div className="space-y-1.5">
    <div className="flex justify-between items-center">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-[10px] font-black text-white/60 uppercase tracking-wider truncate max-w-[140px]">{label}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-sm font-black text-white">{pct.toFixed(0)}%</span>
        <span className="text-[9px] text-white/30 font-semibold">({completed}/{total})</span>
      </div>
    </div>
    <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 1.1, ease: 'easeOut', delay }}
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
      />
    </div>
  </div>
);

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-950/95 border border-white/10 p-3 rounded-xl shadow-2xl text-xs">
      <p className="text-white/50 font-black uppercase tracking-widest mb-1.5">{payload[0]?.payload?.label}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.fill || p.color }} />
          <span className="text-white/70 font-semibold">{p.name}:</span>
          <span className="text-white font-black">{p.value}</span>
        </div>
      ))}
    </div>
  );
};

const PageSkeleton: React.FC = () => (
  <div className="space-y-8 animate-pulse">
    <div className="h-10 w-64 bg-white/5 rounded-xl" />
    <div className="grid grid-cols-3 gap-4">
      {[1, 2, 3].map(i => <div key={i} className="h-28 bg-white/5 rounded-2xl" />)}
    </div>
    <div className="h-64 bg-white/5 rounded-2xl" />
    <div className="h-80 bg-white/5 rounded-2xl" />
  </div>
);

// ── Sección Corto Plazo ───────────────────────────────────────────────────────

const ShortTermSection: React.FC<{ data: AchievementsSummary }> = ({ data }) => {
  const { short_term, narrative } = data;
  const bullets = parseBullets(narrative.short_term);

  const barData = Object.entries(short_term.by_label)
    .map(([label, stats], i) => ({ label, pct: stats.progress, completed: stats.completed, total: stats.total, fill: palette(i) }))
    .sort((a, b) => b.pct - a.pct);

  const radarData = barData.slice(0, 6).map(d => ({ subject: d.label.length > 12 ? d.label.slice(0, 12) + '…' : d.label, A: d.pct }));

  return (
    <div className="space-y-8">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiBlock value={short_term.total_completed} label="Completadas" sub={`de ${short_term.total_issues}`} accent />
        <KpiBlock value={`${short_term.overall_progress}%`} label="Progreso global" />
        <KpiBlock value={`${short_term.velocity >= 0 ? '+' : ''}${short_term.velocity}`} label="Velocidad" sub="vs ciclo anterior" />
        <KpiBlock value={short_term.cycle_name} label="Ciclo activo" />
      </div>

      {/* Listado IA */}
      {bullets.length > 0 && (
        <div className="glass-panel rounded-2xl border border-white/10 p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="p-1.5 bg-premium-blue/20 rounded-lg">
              <Sparkles size={14} className="text-premium-blue" />
            </div>
            <h3 className="text-[10px] font-black text-white/50 uppercase tracking-widest">
              Logros alcanzados — identificados por IA
            </h3>
          </div>
          <BulletList bullets={bullets} color="#0ea5e9" />
        </div>
      )}

      {/* Gráficas: BarChart + Radar */}
      {barData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Barra de progreso por área */}
          <div className="glass-panel rounded-2xl border border-white/10 p-6">
            <h3 className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-5">
              Progreso por área · ciclo actual
            </h3>
            <div className="space-y-3">
              {barData.map((d, i) => (
                <ProgressBar
                  key={d.label}
                  label={d.label}
                  completed={d.completed}
                  total={d.total}
                  pct={d.pct}
                  color={d.fill}
                  delay={i * 0.07}
                />
              ))}
            </div>
          </div>

          {/* Radar chart */}
          {radarData.length >= 3 && (
            <div className="glass-panel rounded-2xl border border-white/10 p-6 flex flex-col">
              <h3 className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-5">
                Cobertura por área
              </h3>
              <div className="flex-1 min-h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="70%">
                    <PolarGrid stroke="rgba(255,255,255,0.08)" />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 9, fontWeight: 700 }}
                    />
                    <Radar name="Progreso" dataKey="A" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.15} animationDuration={900} />
                    <Tooltip content={<CustomTooltip />} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Sección Mediano Plazo ─────────────────────────────────────────────────────

const MediumTermSection: React.FC<{ data: AchievementsSummary }> = ({ data }) => {
  const { medium_term, narrative } = data;
  const bullets = parseBullets(narrative.medium_term);
  const trend = TREND_MAP[medium_term.trend] ?? TREND_MAP.estable;
  const TrendIcon = trend.icon;

  const barData = Object.entries(medium_term.by_label)
    .map(([label, avgPct], i) => ({ label, avgPct, fill: palette(i) }))
    .sort((a, b) => b.avgPct - a.avgPct);

  return (
    <div className="space-y-8">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiBlock value={medium_term.avg_velocity} label="Vel. promedio" sub="tareas/ciclo" accent />
        <KpiBlock value={medium_term.cycles_to_completion ?? '—'} label="Ciclos para completar" sub="estimación" />
        <KpiBlock value={medium_term.snapshots_analyzed} label="Ciclos analizados" />
        <div className={`rounded-2xl p-4 border ${trend.bg} flex flex-col items-center justify-center gap-2`}>
          <TrendIcon size={22} className={trend.color} />
          <p className={`text-[10px] font-black uppercase tracking-widest ${trend.color}`}>{trend.label}</p>
          <p className="text-[9px] text-white/30 font-bold">Tendencia</p>
        </div>
      </div>

      {/* Listado IA */}
      {bullets.length > 0 && (
        <div className="glass-panel rounded-2xl border border-white/10 p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="p-1.5 bg-indigo-500/20 rounded-lg">
              <Zap size={14} className="text-indigo-400" />
            </div>
            <h3 className="text-[10px] font-black text-white/50 uppercase tracking-widest">
              Logros proyectados — análisis de tendencia IA
            </h3>
          </div>
          <BulletList bullets={bullets} color="#6366f1" />
        </div>
      )}

      {/* Progreso promedio por etiqueta */}
      {barData.length > 0 && (
        <div className="glass-panel rounded-2xl border border-white/10 p-6">
          <h3 className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-6">
            Progreso promedio por área · últimos {medium_term.snapshots_analyzed} ciclos
          </h3>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9, fontWeight: 700 }}
                  interval={0} angle={-25} textAnchor="end" height={48} />
                <YAxis axisLine={false} tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9, fontWeight: 700 }}
                  domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="avgPct" name="Progreso promedio %" radius={[4, 4, 0, 0]} animationDuration={900}>
                  {barData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Sección Largo Plazo ───────────────────────────────────────────────────────

const LongTermSection: React.FC<{ data: AchievementsSummary }> = ({ data }) => {
  const { long_term, narrative } = data;
  const bullets = parseBullets(narrative.long_term);

  const barData = Object.entries(long_term.by_label)
    .map(([label, stats], i) => ({ label, pct: stats.progress, completed: stats.completed, total: stats.total, fill: palette(i) }))
    .sort((a, b) => b.pct - a.pct);

  const histVel = long_term.history_velocity;

  return (
    <div className="space-y-8">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiBlock value={`${long_term.overall_progress}%`} label="Avance histórico" accent />
        <KpiBlock value={long_term.total_snapshots} label="Ciclos registrados" />
        <KpiBlock value={histVel?.average ?? '—'} label="Vel. histórica prom." sub="tareas/ciclo" />
        <KpiBlock value={histVel?.max ?? '—'} label="Vel. máx. alcanzada" sub="tareas en 1 ciclo" />
      </div>

      {/* Destacados */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {long_term.most_advanced_label && (
          <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3">
            <div className="p-2 bg-emerald-500/20 rounded-xl flex-shrink-0">
              <Star size={16} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Área más avanzada</p>
              <p className="text-base font-black text-white mt-0.5">{long_term.most_advanced_label}</p>
            </div>
          </div>
        )}
        {long_term.needs_attention_label && (
          <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-500/20 flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 rounded-xl flex-shrink-0">
              <AlertCircle size={16} className="text-amber-400" />
            </div>
            <div>
              <p className="text-[9px] font-black text-amber-400 uppercase tracking-widest">Necesita atención</p>
              <p className="text-base font-black text-white mt-0.5">{long_term.needs_attention_label}</p>
            </div>
          </div>
        )}
      </div>

      {/* Listado IA */}
      {bullets.length > 0 && (
        <div className="glass-panel rounded-2xl border border-white/10 p-6">
          <div className="flex items-center gap-2 mb-5">
            <div className="p-1.5 bg-amber-500/20 rounded-lg">
              <Trophy size={14} className="text-amber-400" />
            </div>
            <h3 className="text-[10px] font-black text-white/50 uppercase tracking-widest">
              Avance histórico — análisis de largo plazo IA
            </h3>
          </div>
          <BulletList bullets={bullets} color="#f59e0b" />
        </div>
      )}

      {/* BarChart histórico por área */}
      {barData.length > 0 && (
        <div className="glass-panel rounded-2xl border border-white/10 p-6">
          <h3 className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-6">
            Avance histórico por área
          </h3>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9, fontWeight: 700 }}
                  interval={0} angle={-25} textAnchor="end" height={48} />
                <YAxis axisLine={false} tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 9, fontWeight: 700 }}
                  domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="pct" name="Avance %" radius={[4, 4, 0, 0]} animationDuration={900}>
                  {barData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Página Principal ──────────────────────────────────────────────────────────

const AchievementsPage: React.FC = () => {
  const [data, setData] = useState<AchievementsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<HorizonKey>('short');
  const [lastSnapshotCount, setLastSnapshotCount] = useState(0);

  const { data: firestoreSnapshots } = useCollection('achievements_log');

  const fetchData = useCallback(async (regenerate = false) => {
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

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (firestoreSnapshots.length > 0 && firestoreSnapshots.length !== lastSnapshotCount) {
      setLastSnapshotCount(firestoreSnapshots.length);
      if (lastSnapshotCount > 0) fetchData();
    }
  }, [firestoreSnapshots, lastSnapshotCount, fetchData]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    await fetchData(true);
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 pb-12">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-amber-500/15 rounded-xl border border-amber-500/20">
                <Trophy size={18} className="text-amber-400" />
              </div>
              <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.25em]">
                Inteligencia de Proyecto
              </span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">Logros del Proyecto</h1>
            <p className="text-white/40 text-sm">Análisis inteligente por ciclo — corto, mediano y largo plazo</p>
            {data?.last_snapshot && (
              <p className="text-[10px] font-bold text-white/25 flex items-center gap-1.5 mt-1">
                <Clock size={10} />
                Último snapshot: {new Date(data.last_snapshot).toLocaleString('es-CO')}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleRegenerate}
              disabled={regenerating || loading}
              className="flex items-center gap-2 bg-white/5 hover:bg-premium-blue/20 border border-white/10 hover:border-premium-blue/40 text-white/70 hover:text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-40"
            >
              <Sparkles size={15} className={regenerating ? 'animate-pulse text-premium-blue' : ''} />
              {regenerating ? 'Generando IA...' : 'Regenerar narrativa IA'}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => fetchData(false)}
              disabled={loading}
              className="flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white px-4 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-40"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </motion.button>
          </div>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : !data ? (
          <div className="glass-panel rounded-2xl border border-white/10 p-16 flex flex-col items-center justify-center text-center gap-4">
            <div className="p-4 bg-white/5 rounded-2xl">
              <Trophy size={40} className="text-white/20" strokeWidth={1} />
            </div>
            <p className="text-white/40 font-black uppercase tracking-widest text-xs">Sin datos — ejecuta una sincronización primero</p>
            <p className="text-white/20 text-xs">El sistema generará el primer snapshot al sincronizar con Plane</p>
          </div>
        ) : (
          <>
            {/* Tabs de horizonte temporal */}
            <div className="grid grid-cols-3 gap-3">
              {HORIZON_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <motion.button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    className={`relative flex flex-col items-center py-4 px-3 rounded-2xl border transition-all text-center ${
                      isActive
                        ? 'bg-premium-blue/15 border-premium-blue/40 shadow-[0_0_30px_rgba(14,165,233,0.1)]'
                        : 'bg-white/[0.03] border-white/8 hover:bg-white/[0.06] hover:border-white/15'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="tab-indicator"
                        className="absolute inset-0 rounded-2xl bg-premium-blue/10"
                      />
                    )}
                    <Icon size={18} className={`mb-2 relative z-10 ${isActive ? 'text-premium-blue' : 'text-white/30'}`} />
                    <span className={`text-xs font-black uppercase tracking-wider relative z-10 ${isActive ? 'text-white' : 'text-white/50'}`}>
                      {tab.label}
                    </span>
                    <span className={`text-[9px] font-semibold mt-0.5 relative z-10 hidden sm:block ${isActive ? 'text-white/50' : 'text-white/25'}`}>
                      {tab.desc}
                    </span>
                    {isActive && (
                      <div className="absolute bottom-2 right-2">
                        <CheckCircle2 size={10} className="text-premium-blue/60" />
                      </div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Contenido del tab activo */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
              >
                {activeTab === 'short'  && <ShortTermSection  data={data} />}
                {activeTab === 'medium' && <MediumTermSection data={data} />}
                {activeTab === 'long'   && <LongTermSection   data={data} />}
              </motion.div>
            </AnimatePresence>

            {/* Navegación entre tabs */}
            <div className="flex justify-between items-center pt-4 border-t border-white/5">
              <button
                onClick={() => {
                  const idx = HORIZON_TABS.findIndex(t => t.key === activeTab);
                  if (idx > 0) setActiveTab(HORIZON_TABS[idx - 1].key);
                }}
                disabled={activeTab === 'short'}
                className="flex items-center gap-2 text-white/40 hover:text-white text-xs font-bold transition-colors disabled:opacity-20"
              >
                ← Anterior
              </button>
              <div className="flex gap-2">
                {HORIZON_TABS.map(t => (
                  <button
                    key={t.key}
                    onClick={() => setActiveTab(t.key)}
                    className={`w-2 h-2 rounded-full transition-all ${activeTab === t.key ? 'bg-premium-blue w-6' : 'bg-white/20 hover:bg-white/40'}`}
                  />
                ))}
              </div>
              <button
                onClick={() => {
                  const idx = HORIZON_TABS.findIndex(t => t.key === activeTab);
                  if (idx < HORIZON_TABS.length - 1) setActiveTab(HORIZON_TABS[idx + 1].key);
                }}
                disabled={activeTab === 'long'}
                className="flex items-center gap-2 text-white/40 hover:text-white text-xs font-bold transition-colors disabled:opacity-20"
              >
                Siguiente <ChevronRight size={12} />
              </button>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AchievementsPage;
