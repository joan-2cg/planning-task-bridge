import React from 'react';
import { motion } from 'framer-motion';
import { Layout, CheckCircle } from 'lucide-react';

interface DistributionChartProps {
  data: Record<string, number>;
  title: string;
  loading: boolean;
}

const STATE_COLORS: Record<string, string> = {
  'BACKLOG': '#94a3b8',
  'BLOCKED': '#ef4444',
  'BLOQUEADAS': '#ef4444',
  'PLANNED': '#0ea5e9',      // Azul solicitado
  'PLANEADO': '#0ea5e9',
  'IN PROGRESS': '#f59e0b',  // Amarillo-Naranja solicitado
  'EN EJECUCIÓN': '#f59e0b',
  'IN REVIEW': '#a855f7',   // Morado solicitado
  'EN REVISIÓN': '#a855f7',
  'CERTIFIED': '#10b981',
  'CERTIFICADO': '#10b981',
  'CANCELLED': '#64748b',
  'CANCELADO': '#64748b'
};

const STATE_NAMES: Record<string, string> = {
  'BACKLOG': 'Backlog',
  'BLOCKED': 'Bloqueadas',
  'BLOQUEADAS': 'Bloqueadas',
  'PLANNED': 'Planeado',
  'PLANEADO': 'Planeado',
  'IN PROGRESS': 'En Ejecución',
  'EN EJECUCIÓN': 'En Ejecución',
  'IN REVIEW': 'En Revisión',
  'EN REVISIÓN': 'En Revisión',
  'CERTIFIED': 'Certificado',
  'CERTIFICADO': 'Certificado',
  'CANCELLED': 'Cancelado',
  'CANCELADO': 'Cancelado'
};

const DistributionChart: React.FC<DistributionChartProps> = ({ data, title, loading }) => {
  if (loading) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-pulse h-[400px] flex flex-col space-y-6">
        <div className="h-4 w-32 bg-slate-100 rounded"></div>
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="space-y-2">
            <div className="flex justify-between"><div className="h-3 w-20 bg-slate-100 rounded"></div><div className="h-3 w-10 bg-slate-100 rounded"></div></div>
            <div className="h-2 w-full bg-slate-50 rounded-full"></div>
          </div>
        ))}
      </div>
    );
  }

  const entries = Object.entries(data)
    .map(([key, value]) => ({
      key: key.toUpperCase(),
      name: STATE_NAMES[key.toUpperCase()] || key,
      value: value
    }))
    .filter(item => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const total = entries.reduce((acc, curr) => acc + curr.value, 0);

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-[400px] flex flex-col overflow-hidden"
    >
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center">
          <Layout size={14} className="mr-2 text-medellin-blue" />
          {title}
        </h3>
        <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-100 uppercase tracking-widest">
          {total} Tareas en total
        </span>
      </div>
      
      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-5">
        {entries.map((item, idx) => {
          const percentage = total > 0 ? (item.value / total) * 100 : 0;
          return (
            <div key={item.key} className="space-y-2 group">
              <div className="flex justify-between items-end">
                <div className="flex items-center space-x-2">
                   <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: STATE_COLORS[item.key] || '#cbd5e1' }}></div>
                   <span className="text-xs font-bold text-slate-700 uppercase tracking-tight">{item.name}</span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-black text-slate-900">{item.value}</span>
                  <span className="text-[10px] font-bold text-slate-400 ml-1.5">({percentage.toFixed(1)}%)</span>
                </div>
              </div>
              
              <div className="h-2 w-full bg-slate-50 rounded-full overflow-hidden border border-slate-100/50">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${percentage}%` }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.2 + (idx * 0.1) }}
                  style={{ backgroundColor: STATE_COLORS[item.key] || '#cbd5e1' }}
                  className="h-full rounded-full shadow-sm relative group-hover:brightness-110 transition-all"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent"></div>
                </motion.div>
              </div>
            </div>
          );
        })}
        
        {entries.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-slate-300 space-y-2 opacity-50">
            <CheckCircle size={40} strokeWidth={1} />
            <p className="text-xs font-black uppercase tracking-widest">Sin datos por mostrar</p>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default DistributionChart;
