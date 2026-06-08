import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, RadarChart, PolarGrid, PolarAngleAxis, Radar, Legend,
} from 'recharts';
import {
  BarChart3, PieChart as PieIcon, TrendingUp, Activity,
  CheckCircle2, Clock, RefreshCw, Loader2, Target,
  Zap, Layers, Filter,
} from 'lucide-react';
import toast from 'react-hot-toast';

import { planeService, PlaneStats, PlaneModule } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';

// ══════════════════════════════════════════════════════════════════════════════
// COLORES Y CONSTANTES
// ══════════════════════════════════════════════════════════════════════════════

const STATE_COLORS: Record<string, string> = {
  BACKLOG:        '#64748b',
  PLANEADO:       '#0ea5e9',
  'EN EJECUCIÓN': '#f59e0b',
  'EN REVISIÓN':  '#a855f7',
  CERTIFICADO:    '#10b981',
  BLOQUEADAS:     '#ef4444',
  CANCELADO:      '#475569',
};

const STATE_TRANSLATIONS: Record<string, string> = {
  PLANNED:        'PLANEADO',
  'IN PROGRESS':  'EN EJECUCIÓN',
  'IN REVIEW':    'EN REVISIÓN',
  CERTIFIED:      'CERTIFICADO',
  CANCELLED:      'CANCELADO',
  BLOCKED:        'BLOQUEADAS',
};

const STATE_ORDER = [
  'BACKLOG', 'PLANEADO', 'EN EJECUCIÓN', 'EN REVISIÓN',
  'CERTIFICADO', 'BLOQUEADAS', 'CANCELADO',
];

const MOD_COLORS = [
  '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6',
  '#ef4444', '#06b6d4', '#f97316', '#84cc16',
  '#ec4899', '#6366f1', '#14b8a6', '#a855f7',
];

type PriorityKey = 'urgent' | 'high' | 'medium' | 'low' | 'none';

const PRIORITY_COLORS: Record<PriorityKey, string> = {
  urgent: '#ef4444',
  high:   '#f97316',
  medium: '#f59e0b',
  low:    '#22c55e',
  none:   '#64748b',
};
const PRIORITY_LABELS: Record<PriorityKey, string> = {
  urgent: 'Urgente',
  high:   'Alta',
  medium: 'Media',
  low:    'Baja',
  none:   'Sin prior.',
};
const PRIORITY_ORDER: PriorityKey[] = ['urgent', 'high', 'medium', 'low', 'none'];
const PRIORITY_SET = new Set<string>(PRIORITY_ORDER);

// ── Tabs ─────────────────────────────────────────────────────────────────────

const TABS = [
  { key: 'resumen',      label: 'Resumen',      icon: Activity  },
  { key: 'modulos',      label: 'Módulos',       icon: BarChart3 },
  { key: 'distribucion', label: 'Distribución',  icon: PieIcon   },
  { key: 'prioridades',  label: 'Prioridades',   icon: Target    },
] as const;

type TabKey = typeof TABS[number]['key'];

// ══════════════════════════════════════════════════════════════════════════════
// TIPOS INTERNOS
// ══════════════════════════════════════════════════════════════════════════════

interface ModuleRow {
  id:         string;
  name:       string;
  fullName:   string;
  total:      number;
  completed:  number;
  percentage: number;
  color:      string;
}

interface CompositionRow {
  name:     string;
  fullName: string;
  [state: string]: string | number;
}

interface PriorityRow {
  name:     string;
  fullName: string;
  urgent:   number;
  high:     number;
  medium:   number;
  low:      number;
  none:     number;
}

// ══════════════════════════════════════════════════════════════════════════════
// HELPERS PUROS
// ══════════════════════════════════════════════════════════════════════════════

function normalizeState(raw: string): string {
  const u = raw.toUpperCase();
  return STATE_TRANSLATIONS[u] ?? u;
}

function modColor(i: number): string {
  return MOD_COLORS[i % MOD_COLORS.length];
}

function trunc(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s;
}

function buildComposition(moduleTasks: any[]): CompositionRow[] {
  const validStates = new Set(STATE_ORDER);
  return moduleTasks.map(m => {
    const row: CompositionRow = { name: trunc(m.name, 13), fullName: m.name };
    STATE_ORDER.forEach(s => { row[s] = 0; });
    (m.tasks || []).forEach((t: any) => {
      const key = normalizeState(t.state || 'BACKLOG');
      const target = validStates.has(key) ? key : 'BACKLOG';
      row[target] = ((row[target] as number) || 0) + 1;
    });
    return row;
  });
}

function buildModuleRows(raw: PlaneModule[]): ModuleRow[] {
  return raw.map((m, i) => ({
    id:         m.id,
    name:       trunc(m.name, 16),
    fullName:   m.name,
    total:      m.totalIssues ?? 0,
    completed:  m.completedIssues ?? 0,
    percentage: m.progressPercentage ?? 0,
    color:      modColor(i),
  }));
}

function buildStateRows(dist: Record<string, number>) {
  return Object.entries(dist)
    .map(([raw, value]) => {
      const key = normalizeState(raw);
      return { name: key, value, fill: STATE_COLORS[key] ?? '#64748b' };
    })
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);
}

function buildPriorityRows(moduleTasks: any[]): PriorityRow[] {
  return moduleTasks.map(m => {
    const row: PriorityRow = {
      name: trunc(m.name, 13), fullName: m.name,
      urgent: 0, high: 0, medium: 0, low: 0, none: 0,
    };
    (m.tasks || []).forEach((t: any) => {
      const p = ((t.priority as string | null) ?? 'none').toLowerCase();
      const key = (PRIORITY_SET.has(p) ? p : 'none') as PriorityKey;
      row[key]++;
    });
    return row;
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// HOOKS
// ══════════════════════════════════════════════════════════════════════════════

function useCountUp(target: number, ms = 1300) {
  const [val, setVal] = useState(0);
  const raf = useRef<number>(0);
  useEffect(() => {
    setVal(0);
    if (target === 0) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / ms, 1);
      const ease = 1 - Math.pow(2, -10 * p);
      setVal(Math.round(ease * target));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms]);
  return val;
}

// ══════════════════════════════════════════════════════════════════════════════
// MOTION VARIANTS
// ══════════════════════════════════════════════════════════════════════════════

const stagger = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};
const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  show:   { opacity: 1, y: 0, transition: { type: 'spring', damping: 22, stiffness: 160 } },
};

// ══════════════════════════════════════════════════════════════════════════════
// MICRO-COMPONENTES
// ══════════════════════════════════════════════════════════════════════════════

// ── Custom recharts Legend ────────────────────────────────────────────────────

const ChartLegend: React.FC<any> = ({ payload }) => {
  if (!payload?.length) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center pt-3 border-t border-white/[0.04]">
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: entry.color ?? entry.fill }} />
          <span className="text-[9px] font-bold text-white/40 uppercase tracking-wide">
            {entry.value}
          </span>
        </div>
      ))}
    </div>
  );
};

// ── Custom Tooltip ────────────────────────────────────────────────────────────

const ChartTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p: any) => (p.value ?? 0) > 0);
  return (
    <div className="bg-slate-950/97 border border-white/10 p-4 rounded-2xl shadow-2xl backdrop-blur-xl min-w-[160px]">
      <p className="text-[9px] font-black text-white/30 uppercase tracking-[0.2em] mb-3 pb-2 border-b border-white/5">
        {label ?? rows[0]?.name}
      </p>
      {rows.length ? rows.map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-4 py-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: p.fill ?? p.color ?? '#0ea5e9' }} />
            <span className="text-[10px] font-bold text-white/60 truncate max-w-[120px]">
              {p.name || p.dataKey}
            </span>
          </div>
          <span className="text-sm font-black text-white flex-shrink-0">{p.value}</span>
        </div>
      )) : <p className="text-white/20 text-[10px]">Sin datos</p>}
    </div>
  );
};

// ── Hero KPI Card ─────────────────────────────────────────────────────────────

const HeroCard: React.FC<{
  icon: React.ElementType;
  label: string;
  sub?: string;
  value: number;
  suffix?: string;
  color: string;
  delay?: number;
}> = ({ icon: Icon, label, sub, value, suffix, color, delay = 0 }) => {
  const count = useCountUp(value, 1400);
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ scale: 1.02, transition: { type: 'spring', damping: 20, stiffness: 300 } }}
      className="relative overflow-hidden rounded-3xl p-6 border cursor-default"
      style={{
        background:  `linear-gradient(135deg, ${color}14 0%, ${color}07 60%, transparent 100%)`,
        borderColor: `${color}28`,
        boxShadow:   `0 0 48px ${color}14, inset 0 0 0 1px ${color}18`,
      }}
    >
      <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-3xl opacity-15 pointer-events-none"
        style={{ backgroundColor: color }} />
      <div className="relative flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-[9px] font-black text-white/30 uppercase tracking-[0.25em] mb-3">{label}</p>
          <div className="flex items-end gap-1.5">
            <span className="text-4xl font-black text-white leading-none tabular-nums">
              {count.toLocaleString('es-CO')}
            </span>
            {suffix && (
              <span className="text-lg font-bold pb-0.5" style={{ color }}>{suffix}</span>
            )}
          </div>
          {sub && <p className="text-[9px] text-white/20 font-bold mt-1.5">{sub}</p>}
        </div>
        <div className="p-2.5 rounded-2xl flex-shrink-0" style={{ backgroundColor: `${color}20` }}>
          <Icon size={18} style={{ color }} />
        </div>
      </div>
    </motion.div>
  );
};

// ── Mini Donut Ring ───────────────────────────────────────────────────────────

const MiniRing: React.FC<{ pct: number; color: string; size?: number; strokeWidth?: number }> = ({
  pct, color, size = 44, strokeWidth = 5,
}) => {
  const r    = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const [dash, setDash] = useState(0);
  const raf = useRef<number>(0);

  useEffect(() => {
    setDash(0);
    const t0 = performance.now();
    const tick = (now: number) => {
      const p    = Math.min((now - t0) / 1200, 1);
      const ease = 1 - Math.pow(2, -10 * p);
      setDash(ease * Math.max(0, Math.min(pct, 100)) * circ / 100);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [pct, circ]);

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke="rgba(255,255,255,0.07)" strokeWidth={strokeWidth} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={color} strokeWidth={strokeWidth} strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`} />
    </svg>
  );
};

// ── Global Ring ───────────────────────────────────────────────────────────────

const GlobalRing: React.FC<{ pct: number }> = ({ pct }) => {
  const R    = 60;
  const CIRC = 2 * Math.PI * R;
  const [dash, setDash] = useState(0);
  const [disp, setDisp] = useState(0);
  const raf = useRef<number>(0);

  useEffect(() => {
    setDash(0); setDisp(0);
    const t0 = performance.now();
    const tick = (now: number) => {
      const p    = Math.min((now - t0) / 2000, 1);
      const ease = 1 - Math.pow(2, -10 * p);
      setDash(ease * Math.max(0, Math.min(pct, 100)) * CIRC / 100);
      setDisp(Math.round(ease * pct));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [pct, CIRC]);

  return (
    <div className="relative w-44 h-44">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 176 176">
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%"   stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <circle cx="88" cy="88" r={R} fill="none"
          stroke="rgba(255,255,255,0.05)" strokeWidth="13" />
        <circle cx="88" cy="88" r={R} fill="none"
          stroke="url(#ringGrad)" strokeWidth="13" strokeLinecap="round"
          strokeDasharray={`${dash} ${CIRC}`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black text-white tabular-nums">{disp}%</span>
        <span className="text-[8px] font-black text-white/25 uppercase tracking-widest mt-0.5">Avance Global</span>
      </div>
    </div>
  );
};

// ── Module Card ───────────────────────────────────────────────────────────────

const ModuleCard: React.FC<{
  mod: ModuleRow; index: number; selected: boolean; onClick: () => void;
}> = ({ mod, index, selected, onClick }) => (
  <motion.div
    layout
    initial={{ opacity: 0, y: 18 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: index * 0.045, ease: [0.22, 1, 0.36, 1], duration: 0.42 }}
    onClick={onClick}
    className="cursor-pointer rounded-2xl p-4 border transition-all duration-300"
    style={{
      background:  selected ? `${mod.color}13` : 'rgba(15,23,42,0.35)',
      borderColor: selected ? `${mod.color}50` : 'rgba(255,255,255,0.07)',
      boxShadow:   selected ? `0 0 24px ${mod.color}18` : undefined,
    }}
    whileHover={{ scale: 1.015 }}
    whileTap={{ scale: 0.98 }}
  >
    <div className="flex items-start justify-between gap-2 mb-3">
      <div className="flex-1 min-w-0">
        <p className="text-[8px] font-black text-white/25 uppercase tracking-widest mb-1">
          Módulo {index + 1}
        </p>
        <p className="text-sm font-black text-white truncate leading-tight">{mod.fullName}</p>
        <p className="text-[9px] text-white/30 mt-0.5">{mod.completed}/{mod.total} completadas</p>
      </div>
      <div className="flex flex-col items-center flex-shrink-0">
        <MiniRing pct={mod.percentage} color={mod.color} size={46} strokeWidth={5} />
        <span className="text-[9px] font-black mt-0.5" style={{ color: mod.color }}>
          {mod.percentage.toFixed(0)}%
        </span>
      </div>
    </div>
    <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${mod.percentage}%` }}
        transition={{ duration: 1.1, ease: 'easeOut', delay: index * 0.045 + 0.2 }}
        className="h-full rounded-full"
        style={{ backgroundColor: mod.color }}
      />
    </div>
  </motion.div>
);

// ══════════════════════════════════════════════════════════════════════════════
// TABS
// ══════════════════════════════════════════════════════════════════════════════

// ── Tab: Resumen ──────────────────────────────────────────────────────────────

const ResumenTab: React.FC<{
  stats:   PlaneStats;
  modules: ModuleRow[];
}> = ({ stats, modules }) => {
  const [sortByCount, setSortByCount] = useState(true);

  const totalCompleted = modules.reduce((a, m) => a + m.completed, 0);
  const pending        = stats.totalIssues - totalCompleted;
  const top4           = [...modules].sort((a, b) => b.percentage - a.percentage).slice(0, 4);

  const stateRows = (() => {
    const rows = buildStateRows(stats.stateDistribution);
    return sortByCount
      ? rows
      : [...rows].sort((a, b) => STATE_ORDER.indexOf(a.name) - STATE_ORDER.indexOf(b.name));
  })();

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-6">

      {/* Hero KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <HeroCard icon={Target}       color="#0ea5e9" delay={0}
          label="Total de Tareas" value={stats.totalIssues}
          sub={`${stats.totalModules ?? modules.length} módulos activos`} />
        <HeroCard icon={CheckCircle2} color="#10b981" delay={0.08}
          label="Completadas" value={totalCompleted}
          sub={`${pending} pendientes`} />
        <HeroCard icon={Zap}          color="#f59e0b" delay={0.16}
          label="Avance Global" value={Math.round(stats.progressPercentage)} suffix="%"
          sub="del proyecto" />
      </div>

      {/* Radial + salud operativa */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        <motion.div variants={fadeUp}
          className="lg:col-span-4 glass-panel rounded-3xl border border-white/10 p-8
                     flex flex-col items-center justify-center gap-6"
        >
          <GlobalRing pct={stats.progressPercentage} />
          <div className="w-full space-y-2">
            {[
              { label: 'Completadas', val: totalCompleted, icon: CheckCircle2, c: '#10b981' },
              { label: 'Pendientes',  val: pending,        icon: Clock,        c: '#f59e0b' },
              { label: 'Módulos',     val: modules.length, icon: Layers,       c: '#8b5cf6' },
            ].map(({ label, val, icon: Icon, c }) => (
              <div key={label}
                className="flex items-center justify-between rounded-xl px-3 py-2 bg-white/[0.03]"
              >
                <div className="flex items-center gap-2">
                  <div className="p-1 rounded-lg" style={{ backgroundColor: `${c}22` }}>
                    <Icon size={11} style={{ color: c }} />
                  </div>
                  <span className="text-[10px] font-bold text-white/40 uppercase">{label}</span>
                </div>
                <span className="text-sm font-black text-white">{val.toLocaleString('es-CO')}</span>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div variants={fadeUp}
          className="lg:col-span-8 glass-panel rounded-3xl border border-white/10 p-6 flex flex-col"
          whileHover={{ boxShadow: '0 0 40px rgba(99,102,241,0.07)' }}
        >
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-indigo-500/15 rounded-xl">
                <Activity size={14} className="text-indigo-400" />
              </div>
              <h3 className="text-sm font-black text-white">Salud Operativa por Estado</h3>
            </div>
            <button
              onClick={() => setSortByCount(v => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[9px] font-black
                         uppercase tracking-wider border transition-all
                         bg-white/[0.03] border-white/10 text-white/40 hover:text-white/70"
            >
              <Filter size={10} />
              {sortByCount ? 'Por cantidad' : 'Por flujo'}
            </button>
          </div>
          <div className="flex-1 min-h-[260px] h-[260px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={String(sortByCount)}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="h-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stateRows}
                    layout="vertical"
                    margin={{ top: 0, right: 40, left: 96, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false}
                      stroke="rgba(255,255,255,0.04)" />
                    <XAxis type="number" hide />
                    <YAxis
                      dataKey="name" type="category" axisLine={false} tickLine={false}
                      tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 9, fontWeight: 800 }}
                    />
                    <Tooltip content={<ChartTooltip />}
                      cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                    <Bar dataKey="value" name="Tareas" animationDuration={900}
                      shape={(props: any) => {
                        const { x = 0, y = 0, width = 0, height = 0, fill } = props;
                        const h = Math.max(0, height), w = Math.max(0, width);
                        if (!h || !w) return <g />;
                        const r = Math.min(6, h / 2, w / 2);
                        return (
                          <path
                            d={`M${x},${y} H${x+w-r} Q${x+w},${y} ${x+w},${y+r} V${y+h-r} Q${x+w},${y+h} ${x+w-r},${y+h} H${x} Z`}
                            fill={fill ?? '#64748b'}
                          />
                        );
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      {/* Top 4 módulos */}
      <motion.div variants={fadeUp} className="glass-panel rounded-3xl border border-white/10 p-6"
        whileHover={{ boxShadow: '0 0 40px rgba(245,158,11,0.06)' }}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-500/15 rounded-xl">
              <TrendingUp size={14} className="text-amber-400" />
            </div>
            <h3 className="text-sm font-black text-white">Top Módulos por Avance</h3>
          </div>
          <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">Top 4</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {top4.map((m, i) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.07, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.02] border border-white/5"
            >
              <MiniRing pct={m.percentage} color={m.color} size={42} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black text-white truncate">{m.fullName}</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="flex-1 h-1 bg-white/5 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${m.percentage}%` }}
                      transition={{ duration: 1, ease: 'easeOut', delay: i * 0.07 + 0.3 }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: m.color }}
                    />
                  </div>
                  <span className="text-[9px] font-black flex-shrink-0" style={{ color: m.color }}>
                    {m.percentage.toFixed(0)}%
                  </span>
                </div>
                <p className="text-[9px] text-white/25 mt-0.5">{m.completed}/{m.total} tareas</p>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
};

// ── Tab: Módulos ──────────────────────────────────────────────────────────────

const ModulosTab: React.FC<{
  modules:       ModuleRow[];
  selectedId:    string | null;
  onSelect:      (id: string | null) => void;
  showCompleted: boolean;
  onToggle:      () => void;
}> = ({ modules, selectedId, onSelect, showCompleted, onToggle }) => {
  const chartData = [...modules].sort((a, b) => b.total - a.total);

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-6">

      {/* Controls */}
      <motion.div variants={fadeUp} className="flex flex-wrap items-center gap-3">
        <button
          onClick={onToggle}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black
                      uppercase tracking-wider transition-all border ${
            showCompleted
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              : 'bg-white/5 border-white/10 text-white/40 hover:text-white/70'
          }`}
        >
          {showCompleted ? 'Vista: Completadas' : 'Vista: Total vs Completadas'}
        </button>
        {selectedId && (
          <button
            onClick={() => onSelect(null)}
            className="text-[10px] font-black text-white/25 hover:text-red-400 transition-colors"
          >
            Limpiar selección ×
          </button>
        )}
      </motion.div>

      {/* BarChart comparativo */}
      <motion.div variants={fadeUp}
        className="glass-panel rounded-3xl border border-white/10 p-6"
        whileHover={{ boxShadow: '0 0 40px rgba(14,165,233,0.06)' }}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-500/15 rounded-xl">
              <BarChart3 size={14} className="text-blue-400" />
            </div>
            <h3 className="text-sm font-black text-white">
              {showCompleted ? 'Completadas por Módulo' : 'Carga de Trabajo por Módulo'}
            </h3>
          </div>
          <span className="text-[9px] font-black text-white/20 uppercase tracking-widest">
            {modules.length} módulos
          </span>
        </div>
        <div className="h-[300px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={String(showCompleted)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="h-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false}
                    stroke="rgba(255,255,255,0.04)" />
                  <XAxis
                    dataKey="name" axisLine={false} tickLine={false}
                    tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 8, fontWeight: 800 }}
                    interval={0} angle={-20} textAnchor="end" height={44}
                  />
                  <YAxis axisLine={false} tickLine={false}
                    tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 700 }} />
                  <Tooltip content={<ChartTooltip />}
                    cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                  <Legend content={<ChartLegend />} />
                  {showCompleted ? (
                    <Bar dataKey="completed" name="Completadas" animationDuration={900}
                      shape={(props: any) => {
                        const { x = 0, y = 0, width = 0, height = 0, color } = props;
                        const h = Math.max(0, height), w = Math.max(0, width);
                        if (!h || !w) return <g />;
                        const r = Math.min(5, w / 2);
                        return <path d={`M${x},${y+r} Q${x},${y} ${x+r},${y} H${x+w-r} Q${x+w},${y} ${x+w},${y+r} V${y+h} H${x} Z`} fill={color ?? '#0ea5e9'} />;
                      }}
                    />
                  ) : (
                    <>
                      <Bar dataKey="total"     name="Total"       fill="#0ea5e9" fillOpacity={0.18} animationDuration={800} />
                      <Bar dataKey="completed" name="Completadas" animationDuration={1000}
                        shape={(props: any) => {
                          const { x = 0, y = 0, width = 0, height = 0, color } = props;
                          const h = Math.max(0, height), w = Math.max(0, width);
                          if (!h || !w) return <g />;
                          const r = Math.min(5, w / 2);
                          return <path d={`M${x},${y+r} Q${x},${y} ${x+r},${y} H${x+w-r} Q${x+w},${y} ${x+w},${y+r} V${y+h} H${x} Z`} fill={color ?? '#10b981'} />;
                        }}
                      />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Grid de módulo cards */}
      <motion.div variants={fadeUp}>
        <p className="text-[9px] font-black text-white/25 uppercase tracking-widest mb-4">
          {modules.length} módulos — clic para seleccionar
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {modules.map((m, i) => (
            <ModuleCard
              key={m.id}
              mod={m}
              index={i}
              selected={selectedId === m.id}
              onClick={() => onSelect(selectedId === m.id ? null : m.id)}
            />
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
};

// ── Tab: Distribución ─────────────────────────────────────────────────────────
// FIX: usa filtro LOCAL — no depende del selectedId global entre tabs

const DistribucionTab: React.FC<{
  modules:       ModuleRow[];
  composition:   CompositionRow[];
  showCompleted: boolean;
}> = ({ modules, composition, showCompleted }) => {
  const [localFilter, setLocalFilter] = useState<string | null>(null);

  const filteredComp = localFilter
    ? composition.filter(d => {
        const mod = modules.find(m => m.id === localFilter);
        return mod ? d.fullName === mod.fullName : true;
      })
    : composition;

  const pieModules = localFilter
    ? modules.filter(m => m.id === localFilter)
    : modules;

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-6">

      {/* Module filter chips */}
      <motion.div variants={fadeUp}
        className="glass-panel rounded-3xl border border-white/10 p-4"
      >
        <div className="flex items-center gap-2 mb-3">
          <Filter size={11} className="text-white/30" />
          <span className="text-[9px] font-black text-white/30 uppercase tracking-widest">
            Filtrar por módulo
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <motion.button
            onClick={() => setLocalFilter(null)}
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider border transition-all ${
              !localFilter
                ? 'bg-white/10 border-white/20 text-white'
                : 'bg-white/[0.02] border-white/8 text-white/30 hover:text-white/60'
            }`}
          >
            Todos
          </motion.button>
          {modules.map(m => (
            <motion.button
              key={m.id}
              onClick={() => setLocalFilter(localFilter === m.id ? null : m.id)}
              whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              className="px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider border transition-all"
              style={localFilter === m.id ? {
                backgroundColor: `${m.color}22`,
                borderColor:     `${m.color}50`,
                color:            m.color,
              } : {
                backgroundColor: 'rgba(255,255,255,0.02)',
                borderColor:     'rgba(255,255,255,0.08)',
                color:           'rgba(255,255,255,0.3)',
              }}
            >
              {m.name}
            </motion.button>
          ))}
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Donut por módulo */}
        <motion.div variants={fadeUp}
          className="lg:col-span-5 glass-panel rounded-3xl border border-white/10 p-6 flex flex-col"
          whileHover={{ boxShadow: '0 0 40px rgba(16,185,129,0.07)' }}
        >
          <div className="flex items-center gap-2 mb-6">
            <div className="p-1.5 bg-emerald-500/15 rounded-xl">
              <PieIcon size={14} className="text-emerald-400" />
            </div>
            <h3 className="text-sm font-black text-white">
              Mix por Módulo — {showCompleted ? 'Completadas' : 'Total'}
            </h3>
          </div>
          <div className="min-h-[260px] flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={String(localFilter) + String(showCompleted)}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="h-full min-h-[260px]"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieModules.map(m => ({ ...m, fill: m.color }))}
                      cx="50%" cy="47%"
                      innerRadius="46%" outerRadius="72%"
                      paddingAngle={3}
                      dataKey={showCompleted ? 'completed' : 'total'}
                      nameKey="fullName"
                      animationBegin={100}
                      animationDuration={1200}
                    />
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-2 border-t border-white/5 pt-4">
            {pieModules.slice(0, 10).map((m, i) => (
              <div key={i} className="flex items-center gap-1.5 min-w-0">
                <div className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: m.color }} />
                <span className="text-[8px] font-bold text-white/35 truncate">{m.name}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Composición apilada por estado */}
        <motion.div variants={fadeUp}
          className="lg:col-span-7 glass-panel rounded-3xl border border-white/10 p-6 flex flex-col"
          whileHover={{ boxShadow: '0 0 40px rgba(245,158,11,0.06)' }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 bg-amber-500/15 rounded-xl">
              <Layers size={14} className="text-amber-400" />
            </div>
            <h3 className="text-sm font-black text-white">
              Composición por Estado
              {localFilter && (
                <span className="text-amber-400/50 font-semibold ml-2 text-xs">
                  · {modules.find(m => m.id === localFilter)?.name}
                </span>
              )}
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {STATE_ORDER.map(s => (
              <div key={s}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/[0.03] border border-white/5"
              >
                <div className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: STATE_COLORS[s] }} />
                <span className="text-[8px] font-black text-white/35 uppercase tracking-wide">{s}</span>
              </div>
            ))}
          </div>

          <div className="flex-1 min-h-[240px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={localFilter ?? 'all'}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.25 }}
                className="h-full min-h-[240px]"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredComp}
                    margin={{ top: 0, right: 8, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false}
                      stroke="rgba(255,255,255,0.04)" />
                    <XAxis
                      dataKey="name" axisLine={false} tickLine={false}
                      tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 8, fontWeight: 800 }}
                      interval={0} angle={-20} textAnchor="end" height={44}
                    />
                    <YAxis hide />
                    <Tooltip content={<ChartTooltip />}
                      cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                    {STATE_ORDER.map((s, idx) => (
                      <Bar
                        key={s} dataKey={s} stackId="stack"
                        fill={STATE_COLORS[s]} name={s}
                        animationDuration={800 + idx * 60}
                        radius={idx === STATE_ORDER.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};

// ── Tab: Prioridades ──────────────────────────────────────────────────────────
// Reemplaza "Operativa" — elimina AreaChart y lista redundantes.
// Muestra: Distribución por prioridad (NUEVO) + Radar de cobertura.

const PrioridadesTab: React.FC<{
  modules:      ModuleRow[];
  priorityRows: PriorityRow[];
}> = ({ modules, priorityRows }) => {
  const [activePriorities, setActivePriorities] = useState<Set<PriorityKey>>(
    () => new Set(PRIORITY_ORDER)
  );
  const [radarTop, setRadarTop] = useState<5 | 8 | 'all'>(8);

  const togglePriority = (p: PriorityKey) =>
    setActivePriorities(prev => {
      const next = new Set(prev);
      if (next.has(p) && next.size === 1) return prev;
      next.has(p) ? next.delete(p) : next.add(p);
      return next;
    });

  const activePriorityList = PRIORITY_ORDER.filter(p => activePriorities.has(p));

  const radarCount = radarTop === 'all' ? modules.length : Math.min(radarTop, modules.length);
  const radarData  = [...modules]
    .sort((a, b) => b.percentage - a.percentage)
    .slice(0, radarCount)
    .map(m => ({ subject: trunc(m.fullName, 11), avance: m.percentage }));

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-6">

      {/* Priority Distribution Stacked Bar */}
      <motion.div variants={fadeUp}
        className="glass-panel rounded-3xl border border-white/10 p-6"
        whileHover={{ boxShadow: '0 0 40px rgba(239,68,68,0.06)' }}
      >
        <div className="flex items-start justify-between mb-5 flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-orange-500/15 rounded-xl">
              <Target size={14} className="text-orange-400" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Distribución por Prioridad</h3>
              <p className="text-[9px] text-white/25 mt-0.5">Tareas por nivel de urgencia en cada módulo</p>
            </div>
          </div>
          {/* Priority filter chips */}
          <div className="flex flex-wrap gap-1.5">
            {PRIORITY_ORDER.map(p => (
              <motion.button
                key={p}
                onClick={() => togglePriority(p)}
                whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[9px] font-black
                            uppercase tracking-wider border transition-all ${
                  !activePriorities.has(p) ? 'bg-white/[0.02] border-white/10 text-white/25 line-through' : ''
                }`}
                style={activePriorities.has(p) ? {
                  backgroundColor: `${PRIORITY_COLORS[p]}22`,
                  borderColor:     `${PRIORITY_COLORS[p]}50`,
                  color:            PRIORITY_COLORS[p],
                } : {}}
              >
                <div className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: PRIORITY_COLORS[p] }} />
                {PRIORITY_LABELS[p]}
              </motion.button>
            ))}
          </div>
        </div>

        <div className="h-[300px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={[...activePriorities].sort().join(',')}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="h-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityRows} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false}
                    stroke="rgba(255,255,255,0.04)" />
                  <XAxis
                    dataKey="name" axisLine={false} tickLine={false}
                    tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 8, fontWeight: 800 }}
                    interval={0} angle={-20} textAnchor="end" height={44}
                  />
                  <YAxis axisLine={false} tickLine={false}
                    tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9 }} />
                  <Tooltip content={<ChartTooltip />}
                    cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                  <Legend content={<ChartLegend />} />
                  {[...activePriorityList].reverse().map((p, idx, arr) => (
                    <Bar
                      key={p}
                      dataKey={p}
                      name={PRIORITY_LABELS[p]}
                      stackId="stack"
                      fill={PRIORITY_COLORS[p]}
                      animationDuration={800 + idx * 80}
                      radius={idx === arr.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Radar de cobertura */}
      {radarData.length >= 3 && (
        <motion.div variants={fadeUp}
          className="glass-panel rounded-3xl border border-white/10 p-6"
          whileHover={{ boxShadow: '0 0 40px rgba(139,92,246,0.07)' }}
        >
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-violet-500/15 rounded-xl">
                <Activity size={14} className="text-violet-400" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white">Cobertura Radar por Módulo</h3>
                <p className="text-[9px] text-white/25 mt-0.5">% de avance distribuido radialmente</p>
              </div>
            </div>
            <div className="flex gap-1.5">
              {([5, 8, 'all'] as const).map(v => (
                <motion.button
                  key={String(v)}
                  onClick={() => setRadarTop(v)}
                  whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                  className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider
                              border transition-all ${
                    radarTop === v
                      ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                      : 'bg-white/[0.02] border-white/10 text-white/30 hover:text-white/60'
                  }`}
                >
                  {v === 'all' ? 'Todos' : `Top ${v}`}
                </motion.button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={String(radarTop)}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.3 }}
              className="h-[300px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="72%">
                  <PolarGrid stroke="rgba(255,255,255,0.06)" />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: 'rgba(255,255,255,0.35)', fontSize: 8, fontWeight: 700 }}
                  />
                  <Radar
                    name="Avance %" dataKey="avance"
                    stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.15}
                    animationDuration={1000}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend content={<ChartLegend />} />
                </RadarChart>
              </ResponsiveContainer>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      )}
    </motion.div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════════

const AnalyticsPage: React.FC = () => {
  const [stats,        setStats]        = useState<PlaneStats | null>(null);
  const [moduleRows,   setModuleRows]   = useState<ModuleRow[]>([]);
  const [composition,  setComposition]  = useState<CompositionRow[]>([]);
  const [priorityRows, setPriorityRows] = useState<PriorityRow[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [syncing,      setSyncing]      = useState(false);
  const [activeTab,    setActiveTab]    = useState<TabKey>('resumen');
  const [selectedId,   setSelectedId]   = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  const fetchData = useCallback(async (initial = false) => {
    try {
      if (initial) setLoading(true);
      const [r0, r1, r2] = await Promise.allSettled([
        planeService.getStats(),
        planeService.getModules(),
        planeService.getTasksByModule(),
      ]);
      if (r0.status === 'fulfilled') setStats(r0.value);
      if (r1.status === 'fulfilled') setModuleRows(buildModuleRows(r1.value));
      if (r2.status === 'fulfilled') {
        setComposition(buildComposition(r2.value));
        setPriorityRows(buildPriorityRows(r2.value));
      }
    } catch (e) {
      console.error('Analytics fetch error', e);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => { fetchData(true); }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await planeService.syncData();
      await fetchData(false);
      toast.success('Analítica actualizada');
    } catch {
      toast.error('Error al sincronizar');
      setSyncing(false);
    }
  };

  // ── Loading ───────────────────────────────────────────────────────────────

  if (loading) return (
    <DashboardLayout>
      <div className="flex flex-col items-center justify-center h-[60vh] gap-5">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-20 h-20 rounded-full border-2 border-premium-blue/15 animate-ping" />
          <div className="absolute w-14 h-14 rounded-full border border-premium-blue/25 animate-pulse" />
          <Loader2 size={36} className="animate-spin text-premium-blue relative z-10" />
        </div>
        <p className="text-white/35 font-bold text-sm animate-pulse">
          Cargando inteligencia analítica...
        </p>
      </div>
    </DashboardLayout>
  );

  if (!stats) return (
    <DashboardLayout>
      <div className="flex items-center justify-center h-[60vh]">
        <p className="text-white/25 font-bold text-sm">
          Sin datos. Ejecuta una sincronización primero.
        </p>
      </div>
    </DashboardLayout>
  );

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <DashboardLayout>
      <div className="space-y-8 pb-12">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6
                        pb-6 border-b border-white/5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-blue-500/15 rounded-xl border border-blue-500/20">
                <Activity size={16} className="text-premium-blue" />
              </div>
              <span className="text-[10px] font-black text-white/30 uppercase tracking-[0.25em]">
                Business Intelligence
              </span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              Analítica del Proyecto
            </h1>
            <p className="text-white/30 text-sm mt-1">
              {moduleRows.length} módulos · {stats.totalIssues.toLocaleString('es-CO')} tareas · métricas en tiempo real
            </p>
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
            onClick={handleSync} disabled={syncing}
            className="flex items-center gap-2 bg-white/5 hover:bg-premium-blue/15
                       border border-white/10 hover:border-premium-blue/40
                       text-white/70 hover:text-white px-5 py-2.5 rounded-xl
                       text-sm font-bold transition-all disabled:opacity-40"
          >
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Actualizar'}
          </motion.button>
        </div>

        {/* Tab navigation */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-white/[0.03]
                        border border-white/8 w-fit flex-wrap">
          {TABS.map(tab => {
            const Icon   = tab.icon;
            const active = activeTab === tab.key;
            return (
              <motion.button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`relative flex items-center gap-2 px-5 py-2.5 rounded-xl
                            text-[10px] font-black uppercase tracking-wider
                            transition-colors select-none ${
                  active ? 'text-white' : 'text-white/30 hover:text-white/60'
                }`}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                {active && (
                  <motion.div
                    layoutId="analytics-tab-bg"
                    className="absolute inset-0 rounded-xl bg-premium-blue/20
                               border border-premium-blue/35"
                    transition={{ type: 'spring', bounce: 0.22, duration: 0.48 }}
                  />
                )}
                <Icon size={13} className="relative z-10" />
                <span className="relative z-10 hidden sm:inline">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'resumen' && (
              <ResumenTab stats={stats} modules={moduleRows} />
            )}
            {activeTab === 'modulos' && (
              <ModulosTab
                modules={moduleRows}
                selectedId={selectedId}
                onSelect={setSelectedId}
                showCompleted={showCompleted}
                onToggle={() => setShowCompleted(v => !v)}
              />
            )}
            {activeTab === 'distribucion' && (
              <DistribucionTab
                modules={moduleRows}
                composition={composition}
                showCompleted={showCompleted}
              />
            )}
            {activeTab === 'prioridades' && (
              <PrioridadesTab
                modules={moduleRows}
                priorityRows={priorityRows}
              />
            )}
          </motion.div>
        </AnimatePresence>

      </div>
    </DashboardLayout>
  );
};

export default AnalyticsPage;
