import React from 'react';
import { motion } from 'framer-motion';

interface DistributionChartProps {
  data: Record<string, number>;
  title: string;
  loading: boolean;
}

const DistributionChart: React.FC<DistributionChartProps> = ({ data, title, loading }) => {
  if (loading) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-pulse h-64"></div>
    );
  }

  const stateLabels: Record<string, string> = {
    'BACKLOG': '📋 Pendiente',
    'BLOCKED': '🚧 Bloqueado',
    'PLANNED': '🎯 Planeado',
    'IN PROGRESS': '⚙️ En Progreso',
    'IN REVIEW': '👀 En Revisión',
    'CERTIFIED': '✅ Certificado',
    'CANCELLED': '❌ Cancelado'
  };

  const stateOrder = ['BACKLOG', 'BLOCKED', 'PLANNED', 'IN PROGRESS', 'IN REVIEW', 'CERTIFIED', 'CANCELLED'];
  
  // Normalizar data (mayúsculas) para emparejar
  const normalizedData: Record<string, number> = {};
  Object.entries(data).forEach(([k, v]) => { normalizedData[k.toUpperCase()] = v; });
  
  // Construir las entradas
  let entries: [string, number][] = Object.entries(normalizedData);
  
  // Ordenar de mayor a menor según cantidad
  entries.sort((a, b) => b[1] - a[1]);

  const total = entries.reduce((acc, [_, val]) => acc + val, 0);

  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">{title}</h3>
      
      <div className="flex-1 space-y-4">
        {entries.map(([rawLabel, value], idx) => {
          const percentage = total > 0 ? (value / total) * 100 : 0;
          const label = stateLabels[rawLabel] || rawLabel;
          return (
            <div key={rawLabel} className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-slate-700">{label}</span>
                <span className="text-slate-500">{value} ({percentage.toFixed(1)}%)</span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${percentage}%` }}
                  transition={{ duration: 1, delay: idx * 0.1 }}
                  className={`h-full rounded-full ${
                    label.toLowerCase().includes('backlog') ? 'bg-slate-400' :
                    label.toLowerCase().includes('progress') ? 'bg-blue-500' :
                    label.toLowerCase().includes('completed') ? 'bg-emerald-500' :
                    label.toLowerCase().includes('blocked') ? 'bg-red-500' : 'bg-indigo-400'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default DistributionChart;
