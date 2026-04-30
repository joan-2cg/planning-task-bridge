import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, AreaChart, Area, RadarChart, PolarGrid, 
  PolarAngleAxis, PolarRadiusAxis, Radar 
} from 'recharts';
import { 
  BarChart3, PieChart as PieIcon, TrendingUp, Activity, 
  Layers, CheckCircle2, Clock, AlertCircle, RefreshCw, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';

import { planeService, PlaneStats, PlaneModule } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';

// Global cache for Analytics to avoid "empty state" on re-entry
let analyticsStatsCache: PlaneStats | null = null;
let analyticsModulesCache: PlaneModule[] = [];
let analyticsCompositionCache: any[] = [];

// --- Helpers de Transformación ---
const processCompositionData = (moduleTasks: any[]) => {
  const states = ['BACKLOG', 'BLOQUEADAS', 'PLANEADO', 'EN EJECUCIÓN', 'EN REVISIÓN', 'CERTIFICADO', 'CANCELADO'];
  const translations: Record<string, string> = {
      'PLANNED': 'PLANEADO',
      'IN PROGRESS': 'EN EJECUCIÓN',
      'IN REVIEW': 'EN REVISIÓN',
      'CERTIFIED': 'CERTIFICADO',
      'CANCELLED': 'CANCELADO',
      'BLOCKED': 'BLOQUEADAS'
  };

  return moduleTasks.map(m => {
    const counts: Record<string, number> = {};
    states.forEach(s => counts[s] = 0);
    
    m.tasks.forEach((t: any) => {
      const s = translations[t.state?.toUpperCase()] || t.state?.toUpperCase();
      if (counts[s] !== undefined) counts[s]++;
      else if (counts['BACKLOG'] !== undefined) counts['BACKLOG']++; // Fallback
    });

    return {
      name: m.name.length > 15 ? m.name.substring(0, 15) + '...' : m.name,
      fullName: m.name,
      ...counts
    };
  });
};

const AnalyticsPage: React.FC = () => {
  const [stats, setStats] = useState<PlaneStats | null>(analyticsStatsCache);
  const [modules, setModules] = useState<PlaneModule[]>(analyticsModulesCache);
  const [compositionData, setCompositionData] = useState<any[]>(analyticsCompositionCache);
  const [loading, setLoading] = useState(!analyticsStatsCache); // Only full-load if no cache
  const [syncing, setSyncing] = useState(false);

  const fetchData = useCallback(async (isInitial = false) => {
    try {
      if (isInitial && !analyticsStatsCache) setLoading(true);
      
      const results = await Promise.allSettled([
        planeService.getStats(),
        planeService.getModules(),
        planeService.getTasksByModule()
      ]);

      // Process results individually
      if (results[0].status === 'fulfilled') {
        const s = results[0].value;
        setStats(s);
        analyticsStatsCache = s;
      }

      if (results[1].status === 'fulfilled') {
        const m = results[1].value;
        setModules(m);
        analyticsModulesCache = m;
      }

      if (results[2].status === 'fulfilled') {
        const t = results[2].value;
        const processed = processCompositionData(t);
        setCompositionData(processed);
        analyticsCompositionCache = processed;
      }

    } catch (e) {
      console.error("Critical Analytics Error", e);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await planeService.syncData();
      await fetchData(false);
      toast.success('Analítica sincronizada');
    } catch {
      toast.error('Error al sincronizar');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-[60vh]">
          <Loader2 size={40} className="animate-spin text-premium-blue mb-4" />
          <p className="text-white/60 font-medium animate-pulse">Generando inteligencia de datos...</p>
        </div>
      </DashboardLayout>
    );
  }

  // --- Transformación de Datos ---
  
  // 1. Distribución por Módulo (Barras y Dona)
  const moduleData = modules
    .map(m => ({
      name: m.name.length > 20 ? m.name.substring(0, 20) + '...' : m.name,
      fullName: m.name,
      total: m.totalIssues || 0,
      completed: m.completedIssues || 0,
      percentage: m.progressPercentage || 0
    }))
    .sort((a, b) => b.total - a.total);

  // 2. Distribución por Estado
  const stateColors: Record<string, string> = {
    'BACKLOG': '#94a3b8',
    'BLOQUEADAS': '#ef4444',
    'BLOCKED': '#ef4444',
    'PLANEADO': '#0ea5e9',      // Azul solicitado
    'PLANNED': '#0ea5e9',
    'EN EJECUCIÓN': '#f59e0b',  // Amarillo-Naranja solicitado
    'IN PROGRESS': '#f59e0b',
    'EN REVISIÓN': '#a855f7',   // Morado solicitado
    'IN REVIEW': '#a855f7',
    'CERTIFICADO': '#10b981',
    'CANCELADO': '#64748b',
    'CANCELLED': '#64748b'
  };

  const stateData = Object.entries(stats?.stateDistribution || {})
    .map(([name, value]) => {
      const upperName = name.toUpperCase();
      // Mapeo manual de traducción si viene de la API en inglés
      const translations: Record<string, string> = {
        'PLANNED': 'PLANEADO',
        'IN PROGRESS': 'EN EJECUCIÓN',
        'IN REVIEW': 'EN REVISIÓN',
        'CERTIFIED': 'CERTIFICADO',
        'CANCELLED': 'CANCELADO',
        'BLOCKED': 'BLOQUEADAS'
      };
      const displayName = translations[upperName] || upperName;
      
      return {
        name: upperName,
        displayName,
        value,
        fill: stateColors[upperName] || stateColors[displayName] || '#cbd5e1'
      };
    })
    .filter(d => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const totalTasks = stats?.totalIssues || 0;


  // Custom Tooltip para Recharts - Optimizado para Gráficos Apilados y Simples
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      // Filtrar items con valor > 0 para el desglose
      const activeSegments = payload.filter((item: any) => {
        const val = item.payload[item.dataKey] || item.value;
        return val > 0;
      });

      return (
        <div className="bg-slate-950/90 border border-white/10 p-4 rounded-2xl shadow-2xl backdrop-blur-xl min-w-[180px]">
          <p className="text-white font-black text-[10px] mb-3 uppercase tracking-[0.2em] opacity-50 border-b border-white/5 pb-2">
            {label || payload[0].name}
          </p>
          
          <div className="space-y-2.5">
            {activeSegments.length > 0 ? (
              activeSegments.map((item: any, index: number) => {
                // Obtenemos el valor real (no normalizado si es expand)
                const realValue = item.payload[item.dataKey] !== undefined ? item.payload[item.dataKey] : item.value;
                
                return (
                  <div key={index} className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-2.5 h-2.5 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.2)]" 
                        style={{ backgroundColor: item.fill || item.color }} 
                      />
                      <span className="text-white/80 text-[10px] font-bold uppercase tracking-tight">
                        {item.dataKey === 'total' ? 'Total' : item.dataKey}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-blue-300 font-black text-sm">{realValue}</span>
                      <span className="text-white/20 text-[8px] font-bold uppercase">Tareas</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="flex items-center gap-2 text-white/40">
                <div className="w-2 h-2 rounded-full bg-white/10" />
                <p className="text-[10px] font-bold uppercase">Sin tareas asignadas</p>
              </div>
            )}
          </div>

          {/* Indicador de Porcentaje si es aplicable */}
          {payload[0].payload.percentage !== undefined && activeSegments.length === 1 && (
            <div className="mt-3 pt-2 border-t border-white/5">
              <p className="text-emerald-400 text-[9px] font-black uppercase tracking-widest">
                Avance: {payload[0].payload.percentage}%
              </p>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 pb-12">
        {/* Header Estratégico */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-premium-blue mb-1">
              <Activity size={16} />
              <span className="text-[10px] font-black uppercase tracking-[0.3em]">Business Intelligence</span>
            </div>
            <h1 className="text-3xl font-bold text-white">Analítica del Proyecto</h1>
            <p className="text-white/50 mt-1">Visión estratégica y métricas operativas en tiempo real</p>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleManualSync}
            disabled={syncing}
            className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-white px-5 py-2.5 rounded-xl border border-white/10 transition-all font-semibold text-sm backdrop-blur-sm shadow-xl"
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Actualizar Analítica'}
          </motion.button>
        </div>

        {/* KPIs de Estado */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {stateData.map((state, idx) => (
            <motion.div
              key={state.name}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="glass-panel p-4 border-l-4 rounded-xl flex flex-col justify-between"
              style={{ borderLeftColor: state.fill }}
            >
              <span className="text-[10px] font-black text-white/40 uppercase tracking-widest truncate" title={state.displayName}>
                {state.displayName}
              </span>
              <div className="flex items-end justify-between mt-2">
                <span className="text-2xl font-black text-white">{state.value}</span>
                <span className="text-[10px] font-bold text-white/20">
                  {((state.value / totalTasks) * 100).toFixed(1)}%
                </span>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Fila 1: Distribución de Tareas por Módulo */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Barras Verticales: Tareas por Módulo */}
          <div className="lg:col-span-8 glass-panel p-8 rounded-3xl border border-white/10 flex flex-col h-[450px]">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <BarChart3 size={20} className="text-premium-blue" />
                Carga por Módulo de Gestión
              </h3>
            </div>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 700 }}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 700 }}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                  <Bar 
                    dataKey="total" 
                    fill="#0ea5e9" 
                    radius={[6, 6, 0, 0]}
                    animationDuration={1500}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Dona: Composición Porcentual */}
          <div className="lg:col-span-4 glass-panel p-8 rounded-3xl border border-white/10 flex flex-col h-[450px]">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <PieIcon size={20} className="text-emerald-400" />
                Mix del Proyecto
              </h3>
            </div>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={moduleData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="total"
                    animationBegin={0}
                    animationDuration={1500}
                  >
                    {moduleData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={`hsl(${210 + (index * 40)}, 80%, 60%)`} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend 
                    verticalAlign="bottom" 
                    height={36} 
                    iconType="circle"
                    formatter={(value) => <span className="text-[10px] font-bold text-white/40 uppercase tracking-tighter">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Fila 2: Distribución por Estado y Analítica de Profundidad */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Barras Horizontales: Tareas por Estado */}
          <div className="lg:col-span-5 glass-panel p-8 rounded-3xl border border-white/10 flex flex-col h-[400px]">
            <h3 className="text-lg font-bold text-white mb-8 flex items-center gap-2">
              <TrendingUp size={20} className="text-indigo-400" />
              Estado de Salud Operativo
            </h3>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stateData} layout="vertical" margin={{ top: 0, right: 30, left: 40, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis type="number" hide />
                  <YAxis 
                    dataKey="displayName" 
                    type="category" 
                    axisLine={false} 
                    tickLine={false}
                    tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 10, fontWeight: 700 }}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                  <Bar 
                    dataKey="value" 
                    radius={[0, 4, 4, 0]}
                    animationDuration={1500}
                  >
                    {stateData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gráfico de Barras Apiladas (Módulo + Estado) - Composición */}
          <div className="lg:col-span-7 glass-panel p-8 rounded-3xl border border-white/10 flex flex-col h-[400px]">
             <h3 className="text-lg font-bold text-white mb-8 flex items-center gap-2">
              <Layers size={20} className="text-amber-400" />
              Composición de Módulos (Estado)
            </h3>
            <div className="flex-1 w-full h-full min-h-[300px]">
               <ResponsiveContainer width="100%" height="100%" minHeight={300}>
                 <BarChart data={compositionData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }} stackOffset="expand">
                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                   <XAxis 
                     dataKey="name" 
                     axisLine={false} 
                     tickLine={false} 
                     tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 700 }}
                   />
                   <YAxis hide />
                   <Tooltip 
                     content={<CustomTooltip />} 
                     cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                   />
                    <Legend 
                     verticalAlign="top" 
                     align="center"
                     iconType="circle"
                     layout="horizontal"
                     width={800}
                     wrapperStyle={{ 
                       fontSize: '8px', 
                       fontWeight: 800, 
                       paddingBottom: '25px', 
                       textTransform: 'uppercase',
                       width: '100%',
                       display: 'flex',
                       justifyContent: 'center',
                       left: 0
                     }}
                   />
                   <Bar dataKey="BACKLOG" stackId="a" fill={stateColors['BACKLOG']} radius={[0, 0, 0, 0]} />
                   <Bar dataKey="BLOQUEADAS" stackId="a" fill={stateColors['BLOQUEADAS']} />
                   <Bar dataKey="PLANEADO" stackId="a" fill={stateColors['PLANEADO']} />
                   <Bar dataKey="EN EJECUCIÓN" stackId="a" fill={stateColors['EN EJECUCIÓN']} />
                   <Bar dataKey="EN REVISIÓN" stackId="a" fill={stateColors['EN REVISIÓN']} />
                   <Bar dataKey="CERTIFICADO" stackId="a" fill={stateColors['CERTIFICADO']} />
                   <Bar dataKey="CANCELADO" stackId="a" fill={stateColors['CANCELADO']} radius={[6, 6, 0, 0]} />
                 </BarChart>
               </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Global Progress Radial */}
        <div className="glass-panel p-8 rounded-3xl border border-white/10 flex flex-col items-center justify-center h-[300px]">
            <div className="flex items-center gap-8">
               <div className="relative w-40 h-40">
                  <svg className="w-full h-full" viewBox="0 0 100 100">
                    <circle 
                      className="text-white/5 stroke-current" 
                      strokeWidth="10" 
                      fill="transparent" 
                      r="40" cx="50" cy="50" 
                    />
                    <circle 
                      className="text-premium-blue stroke-current" 
                      strokeWidth="10" 
                      strokeDasharray={`${stats?.progressPercentage || 0 * 2.51}, 251`}
                      strokeLinecap="round" 
                      fill="transparent" 
                      r="40" cx="50" cy="50" 
                      style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%', transition: 'all 1.5s ease-out' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-black text-white">{stats?.progressPercentage}%</span>
                    <span className="text-[8px] font-black text-white/40 uppercase tracking-widest">Global</span>
                  </div>
               </div>
               
               <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-500/20 rounded-lg"><CheckCircle2 className="text-emerald-400" size={16} /></div>
                    <div>
                      <p className="text-white font-bold text-xl">{modules.reduce((acc, m) => acc + m.completedIssues, 0)}</p>
                      <p className="text-[10px] font-bold text-white/40 uppercase tracking-tighter">Completadas</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-500/20 rounded-lg"><Clock className="text-blue-400" size={16} /></div>
                    <div>
                      <p className="text-white font-bold text-xl">{totalTasks - modules.reduce((acc, m) => acc + m.completedIssues, 0)}</p>
                      <p className="text-[10px] font-bold text-white/40 uppercase tracking-tighter">Pendientes</p>
                    </div>
                  </div>
               </div>
            </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AnalyticsPage;
