import React from 'react';
import { FileText, CheckCircle, TrendingUp, AlertCircle, Layers } from 'lucide-react';
import StatCard from './StatCard';
import { PlaneStats } from '../../api/plane';

interface StatsGridProps {
  stats: PlaneStats | null;
  loading: boolean;
}

const StatsGrid: React.FC<StatsGridProps> = ({ stats, loading }) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-40 bg-slate-100 rounded-2xl"></div>
        ))}
      </div>
    );
  }

  if (!stats) return null;

  const cards = [
    { 
      label: 'Tareas Totales', 
      value: stats.totalIssues, 
      icon: FileText, 
      color: 'text-blue-600', 
      bg: 'bg-blue-50' 
    },
    { 
      label: 'Avance Estratégico', 
      value: `${stats.progressPercentage}%`, 
      icon: CheckCircle, 
      color: 'text-emerald-600', 
      bg: 'bg-emerald-50',
      trend: stats.progressPercentage > 50 ? 'Estable' : 'Iniciando'
    },
    { 
      label: 'Módulos Activos', 
      value: stats.moduleStats.length, 
      icon: Layers, 
      color: 'text-indigo-600', 
      bg: 'bg-indigo-50' 
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {cards.map((card, idx) => (
        <StatCard key={idx} {...card} />
      ))}
    </div>
  );
};

export default StatsGrid;
