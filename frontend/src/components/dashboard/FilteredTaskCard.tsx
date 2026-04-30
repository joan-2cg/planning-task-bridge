import React from 'react';
import { motion } from 'framer-motion';
import { 
  Calendar, 
  Tag, 
  Layers, 
  Clock, 
  AlertCircle,
  CheckCircle2,
  Circle
} from 'lucide-react';
import { TaskByModule, Priority } from '../../api/plane';

interface FilteredTaskCardProps {
  task: TaskByModule;
  moduleName: string;
  index: number;
}

const FilteredTaskCard: React.FC<FilteredTaskCardProps> = ({ task, moduleName, index }) => {
  const getPriorityInfo = (priority: Priority) => {
    switch (priority) {
      case 'urgent': return { color: 'text-red-500 bg-red-500/10 border-red-500/20', icon: AlertCircle, label: 'Urgente' };
      case 'high': return { color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: AlertCircle, label: 'Alta' };
      case 'medium': return { color: 'text-blue-500 bg-blue-500/10 border-blue-500/20', icon: Circle, label: 'Media' };
      case 'low': return { color: 'text-slate-500 bg-slate-500/10 border-slate-500/20', icon: Circle, label: 'Baja' };
      default: return { color: 'text-slate-400 bg-slate-400/10 border-slate-400/20', icon: Circle, label: 'Sin Prioridad' };
    }
  };

  const getStatusInfo = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('hecho') || s.includes('completado') || s.includes('certified')) {
      return { color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle2 };
    }
    if (s.includes('proceso') || s.includes('progress')) {
      return { color: 'text-medellin-blue bg-medellin-blue/10 border-medellin-blue/20', icon: Clock };
    }
    return { color: 'text-slate-400 bg-slate-400/10 border-slate-400/20', icon: Circle };
  };

  const pInfo = getPriorityInfo(task.priority);
  const sInfo = getStatusInfo(task.state);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      whileHover={{ y: -5, scale: 1.01 }}
      className="group glass-panel p-5 border border-white/10 hover:border-white/20 transition-all duration-300 relative overflow-hidden"
    >
      {/* Decorative Gradient Background */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-medellin-blue/5 blur-3xl -mr-10 -mt-10 group-hover:bg-medellin-blue/10 transition-colors" />

      <div className="flex flex-col h-full space-y-4">
        {/* Header: Submodule & ID */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
            <Layers size={12} className="text-medellin-blue" />
            <span className="text-[10px] font-black text-white/60 uppercase tracking-widest truncate max-w-[150px]">
              {moduleName}
            </span>
          </div>
          <span className="text-[10px] font-mono text-white/30 font-bold tracking-tighter">
            #{task.displayId}
          </span>
        </div>

        {/* Title */}
        <div className="space-y-1">
          <h3 className="text-sm lg:text-base font-black text-white group-hover:text-medellin-blue transition-colors leading-tight line-clamp-2 uppercase">
            {task.name}
          </h3>
        </div>

        {/* Status & Priority Row */}
        <div className="flex flex-wrap gap-2">
          <div className={`flex items-center space-x-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${sInfo.color}`}>
            <sInfo.icon size={12} strokeWidth={3} />
            <span>{task.state}</span>
          </div>
          <div className={`flex items-center space-x-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${pInfo.color}`}>
            <pInfo.icon size={12} strokeWidth={3} />
            <span>{pInfo.label}</span>
          </div>
        </div>

        {/* Tags Section */}
        {task.labels && task.labels.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/5">
            {task.labels.map((label, lidx) => (
              <div 
                key={lidx}
                className="flex items-center space-x-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/5 text-[9px] font-bold text-white/50"
              >
                <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: label.color }} />
                <span>{label.name}</span>
              </div>
            ))}
          </div>
        )}

        {/* Footer: Date */}
        <div className="mt-auto pt-3 flex items-center justify-between text-[10px] text-white/30 font-bold uppercase tracking-widest">
          <div className="flex items-center space-x-2">
            <Clock size={12} />
            <span>Actualizado</span>
          </div>
          <span>{task.updatedAt ? new Date(task.updatedAt).toLocaleDateString() : 'N/A'}</span>
        </div>
      </div>
    </motion.div>
  );
};

export default FilteredTaskCard;
