import React from 'react';
import { motion } from 'framer-motion';
import { Layout, ChevronRight, TrendingUp } from 'lucide-react';
import { ModuleStat, PlaneModule } from '../../api/plane';
import ProgressBar from './ProgressBar';

interface ModuleCardProps {
  module: ModuleStat | PlaneModule;
  onClick?: () => void;
  isSelected?: boolean;
  index?: number;
}

const ModuleCard: React.FC<ModuleCardProps> = ({
  module,
  onClick,
  isSelected = false,
  index = 0
}) => {
  const getStatusBadge = (percentage: number) => {
    if (percentage === 100) {
      return { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'COMPLETADO' };
    }
    if (percentage >= 50) {
      return { bg: 'bg-blue-100', text: 'text-blue-700', label: 'EN PROGRESO' };
    }
    if (percentage > 0) {
      return { bg: 'bg-amber-100', text: 'text-amber-700', label: 'INICIADO' };
    }
    return { bg: 'bg-slate-100', text: 'text-slate-700', label: 'PENDIENTE' };
  };

  // Handle both ModuleStat and PlaneModule types by treating it as a raw object
  const m = module as any;
  const moduleName = m.name;
  const totalIssues = m.totalIssues;
  const completedIssues = m.completedIssues;
  const progressPercentage = m.progressPercentage;

  const status = getStatusBadge(progressPercentage);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      whileHover={{ y: -8, shadow: '0 20px 40px rgba(0,0,0,0.1)' }}
      onClick={onClick}
      className={`
        cursor-pointer p-6 rounded-2xl border-2 transition-all duration-300
        ${isSelected 
          ? 'border-medellin-blue bg-blue-50 shadow-xl ring-2 ring-medellin-blue ring-opacity-20' 
          : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm hover:shadow-lg'
        }
      `}
    >
      {/* Header */}
      <div className="flex justify-between items-start mb-4">
        <div className="flex items-start space-x-3">
          <div className={`p-2.5 rounded-xl ${isSelected ? 'bg-medellin-blue text-white' : 'bg-slate-100 text-medellin-blue'}`}>
            <Layout size={18} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0 mr-2">
            <h3 className="text-sm font-bold text-slate-900 line-clamp-2" title={moduleName}>{moduleName}</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {completedIssues} de {totalIssues} tareas
            </p>
          </div>
        </div>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap ml-2 ${status.bg} ${status.text}`}>
          {status.label}
        </span>
      </div>

      {/* Progress */}
      <div className="mb-4">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Progreso</span>
          <span className="text-lg font-black text-medellin-blue">{progressPercentage}%</span>
        </div>
        <ProgressBar percentage={progressPercentage} size="md" animated={false} />
      </div>

      {/* Stats Row */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <div className="flex items-center space-x-4 flex-1">
          <div className="text-center">
            <p className="text-xs font-bold text-slate-600 uppercase tracking-tighter">Completadas</p>
            <p className="text-lg font-black text-green-600 mt-0.5">{completedIssues}</p>
          </div>
          <div className="h-8 border-l border-slate-200"></div>
          <div className="text-center">
            <p className="text-xs font-bold text-slate-600 uppercase tracking-tighter">Restantes</p>
            <p className="text-lg font-black text-amber-600 mt-0.5">
              {totalIssues - completedIssues}
            </p>
          </div>
        </div>
        <div className={`p-2 rounded-lg transition-all ${isSelected ? 'bg-medellin-blue text-white' : 'bg-slate-100 text-slate-400 group-hover:text-medellin-blue'}`}>
          <ChevronRight size={18} strokeWidth={3} />
        </div>
      </div>

      {/* Trend Indicator */}
      <div className="mt-4 flex items-center space-x-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
        <TrendingUp size={12} />
        <span>Sincronizado con Plane</span>
      </div>
    </motion.div>
  );
};

export default ModuleCard;
