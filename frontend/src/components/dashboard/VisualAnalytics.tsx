import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend 
} from 'recharts';
import { Layout, PieChart as PieIcon, BarChart3, Filter } from 'lucide-react';

interface VisualAnalyticsProps {
  stateData: Record<string, number>;
  priorityData: Record<string, number>;
  loading: boolean;
}

const STATE_COLORS: Record<string, string> = {
  'BACKLOG': '#94a3b8',
  'BLOCKED': '#ef4444',
  'PLANNED': '#818cf8',
  'IN PROGRESS': '#0ea5e9',
  'IN REVIEW': '#f59e0b',
  'CERTIFIED': '#10b981',
  'CANCELLED': '#64748b'
};

const PRIORITY_COLORS: Record<string, string> = {
  'urgent': '#ef4444',
  'high': '#f97316',
  'medium': '#0ea5e9',
  'low': '#22c55e',
  'none': '#94a3b8'
};

const VisualAnalytics: React.FC<VisualAnalyticsProps> = ({ stateData, priorityData, loading }) => {
  const [view, setView] = useState<'state' | 'priority'>('state');

  if (loading) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-pulse h-[450px] flex flex-col space-y-6">
        <div className="flex justify-between">
          <div className="h-4 w-32 bg-slate-100 rounded"></div>
          <div className="h-4 w-20 bg-slate-100 rounded"></div>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="w-48 h-48 rounded-full border-8 border-slate-50 border-t-slate-100 animate-spin"></div>
        </div>
      </div>
    );
  }

  const stateEntries = Object.entries(stateData)
    .map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(),
      value,
      color: STATE_COLORS[name.toUpperCase()] || '#cbd5e1'
    }))
    .filter(d => d.value > 0);

  const priorityEntries = Object.entries(priorityData)
    .map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(),
      value,
      color: PRIORITY_COLORS[name.toLowerCase()] || '#cbd5e1'
    }))
    .filter(d => d.value > 0);

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-white/10 text-xs">
          <p className="font-bold mb-1 uppercase tracking-wider">{payload[0].name}</p>
          <p className="text-blue-300 font-black text-lg">{payload[0].value} Tareas</p>
        </div>
      );
    }
    return null;
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-[450px] flex flex-col overflow-hidden group"
    >
      {/* Header & Tabs */}
      <div className="flex flex-col space-y-4 mb-6">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center">
            <Layout size={14} className="mr-2 text-medellin-blue" />
            Módulo de Analítica Estratégica
          </h3>
          <div className="flex bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setView('state')}
              className={`p-1.5 rounded-md transition-all ${view === 'state' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
              title="Por Estado"
            >
              <PieIcon size={16} />
            </button>
            <button
              onClick={() => setView('priority')}
              className={`p-1.5 rounded-md transition-all ${view === 'priority' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
              title="Por Prioridad"
            >
              <BarChart3 size={16} />
            </button>
          </div>
        </div>
        <p className="text-sm font-bold text-slate-800">
          {view === 'state' ? 'Distribución Visual por Estado' : 'Carga Operativa por Prioridad'}
        </p>
      </div>

      <div className="flex-1 min-h-0">
        <AnimatePresence mode="wait">
          {view === 'state' ? (
            <motion.div 
              key="state-pie"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="h-full w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stateEntries}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={95}
                    paddingAngle={5}
                    dataKey="value"
                    animationBegin={0}
                    animationDuration={1200}
                  >
                    {stateEntries.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend 
                    verticalAlign="bottom" 
                    height={36} 
                    iconType="circle"
                    formatter={(value) => <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            </motion.div>
          ) : (
            <motion.div 
              key="priority-bar"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="h-full w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityEntries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                  <Bar 
                    dataKey="value" 
                    radius={[6, 6, 0, 0]}
                    animationDuration={1200}
                  >
                    {priorityEntries.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {stateEntries.length === 0 && priorityEntries.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm z-10 text-slate-300 pointer-events-none">
          <Filter size={48} strokeWidth={1} className="mb-4" />
          <p className="text-xs font-black uppercase tracking-widest">Esperando datos operativos...</p>
        </div>
      )}
    </motion.div>
  );
};

export default VisualAnalytics;
