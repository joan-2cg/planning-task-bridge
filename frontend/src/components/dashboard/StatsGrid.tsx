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

  const activeModulesCount = (stats.moduleStats || []).filter(
    m => m.name !== 'General' && m.totalIssues > 0
  ).length;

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
      label: 'Módulos Totales', 
      value: stats.totalModules || 0,
      icon: Layers, 
      color: 'text-indigo-600', 
      bg: 'bg-indigo-50' 
    },
    { 
      label: 'Módulos Activos', 
      value: activeModulesCount, 
      icon: Layers, 
      color: 'text-purple-600', 
      bg: 'bg-purple-50' 
    }
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
      {cards.map((card, idx) => (
        <StatCard key={idx} {...card} />
      ))}
    </div>
  );
};

export default StatsGrid;
