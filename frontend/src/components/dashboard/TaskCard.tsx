import React from 'react';
import { motion } from 'framer-motion';
import { 
  Calendar, Tag, AlertCircle, 
  Flag, CheckCircle2, Clock, PlayCircle, 
  Hash, Layers, ChevronRight, X
} from 'lucide-react';
import { TaskByModule } from '../../api/plane';

interface TaskCardProps {
  task: TaskByModule;
  onClick?: () => void;
}

const getPriorityStyles = (priority: string | null) => {
  const p = priority?.toLowerCase();
  switch (p) {
    case 'urgent':
      return { bg: 'bg-red-50', text: 'text-red-600', icon: <Flag size={10} className="fill-red-500" />, label: 'Urgente' };
    case 'high':
      return { bg: 'bg-orange-50', text: 'text-orange-600', icon: <Flag size={10} className="fill-orange-500" />, label: 'Alta' };
    case 'medium':
      return { bg: 'bg-blue-50', text: 'text-blue-600', icon: <Flag size={10} className="fill-blue-500" />, label: 'Media' };
    case 'low':
      return { bg: 'bg-green-50', text: 'text-green-600', icon: <Flag size={10} className="fill-green-500" />, label: 'Baja' };
    default:
      return { bg: 'bg-slate-50', text: 'text-slate-400', icon: <Flag size={10} />, label: 'Sin prioridad' };
  }
};

const getStatusStyles = (state: string, statusGroup?: string) => {
  const s = state.toLowerCase();
  const group = statusGroup?.toLowerCase() || '';

  // Completed / Certified
  if (group === 'completed' || s.includes('certified') || s.includes('terminado')) {
    return {
      bg: 'bg-emerald-50/80',
      border: 'border-emerald-100',
      text: 'text-emerald-700',
      accent: 'bg-emerald-500',
      icon: <CheckCircle2 size={12} className="text-emerald-600" />,
      label: 'Certificado'
    };
  }

  // Started / In Progress
  if (group === 'started' || s.includes('progress') || s.includes('ejecución')) {
    return {
      bg: 'bg-blue-50/80',
      border: 'border-blue-100',
      text: 'text-blue-700',
      accent: 'bg-medellin-blue',
      icon: <PlayCircle size={12} className="text-blue-600" />,
      label: 'En Ejecución'
    };
  }

  // Review
  if (s.includes('review') || s.includes('revisión')) {
    return {
      bg: 'bg-purple-50/80',
      border: 'border-purple-100',
      text: 'text-purple-700',
      accent: 'bg-purple-500',
      icon: <AlertCircle size={12} className="text-purple-600" />,
      label: 'En Revisión'
    };
  }

  // Blocked
  if (group === 'blocked' || s.includes('block') || s.includes('bloqueado')) {
    return {
      bg: 'bg-rose-50/80',
      border: 'border-rose-100',
      text: 'text-rose-700',
      accent: 'bg-rose-500',
      icon: <AlertCircle size={12} className="text-rose-600" />,
      label: 'Bloqueado'
    };
  }

  // Unstarted / Planned
  if (group === 'unstarted' || s.includes('planned') || s.includes('planeado')) {
    return {
      bg: 'bg-amber-50/80',
      border: 'border-amber-100',
      text: 'text-amber-700',
      accent: 'bg-amber-500',
      icon: <Clock size={12} className="text-amber-600" />,
      label: 'Planeado'
    };
  }

  // Cancelled
  if (group === 'cancelled' || s.includes('cancel')) {
    return {
      bg: 'bg-slate-100/80',
      border: 'border-slate-200',
      text: 'text-slate-500',
      accent: 'bg-slate-400',
      icon: <X size={12} />,
      label: 'Cancelado'
    };
  }

  // Default / Backlog
  return {
    bg: 'bg-slate-50/80',
    border: 'border-slate-100',
    text: 'text-slate-600',
    accent: 'bg-slate-400',
    icon: <Layers size={12} className="text-slate-500" />,
    label: 'Backlog'
  };
};

const TaskCard: React.FC<TaskCardProps> = ({ task, onClick }) => {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && !['completed', 'certified', 'done'].includes(task.state.toLowerCase());
  const priority = getPriorityStyles(task.priority);
  const status = getStatusStyles(task.state, task.statusGroup);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ 
        y: -6, 
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.08)',
        borderColor: 'rgba(59,130,246,0.3)'
      }}
      onClick={onClick}
      className={`group relative flex flex-col rounded-3xl border transition-all duration-500 cursor-pointer overflow-hidden ${status.bg} ${status.border} p-6 h-full shadow-sm hover:shadow-2xl`}
    >
      {/* Glossy State Decor */}
      <div className={`absolute -right-16 -top-16 w-32 h-32 rounded-full blur-3xl opacity-20 transition-all duration-700 group-hover:scale-150 ${status.accent}`} />

      {/* Subdivision 1: Main Content (ID, Badge, Title & Labels) */}
      <div className="flex-1 flex flex-col relative z-10">
        <div className="flex items-center justify-between mb-4">
          <div className="bg-white/60 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-white/50 shadow-sm">
            <span className="text-[9px] font-black text-slate-500 font-mono tracking-tighter">
              {task.displayId}
            </span>
          </div>
          
          <div className={`flex items-center px-3 py-1 rounded-full backdrop-blur-sm shadow-sm border ${status.text} ${status.border} bg-white/40 text-[9px] font-black uppercase tracking-wider`}>
             <span className="mr-2">{status.icon}</span>
             {status.label}
          </div>
        </div>

        <div className="mb-4">
          <h4 className="text-[15px] font-black text-slate-900 leading-snug group-hover:text-medellin-blue transition-colors duration-300 mb-3">
            {task.name}
          </h4>
          
          {/* Labels Integrated */}
          <div className="flex flex-wrap gap-1.5">
            {task.labels && task.labels.length > 0 ? (
              task.labels.map((label: any, idx) => {
                const labelName = typeof label === 'string' ? label : label.name;
                const labelColor = (typeof label === 'object' && label?.color) ? label.color : '#3b82f6';
                
                return (
                  <motion.div 
                    key={idx} 
                    className="flex items-center px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest border border-current/20 shadow-sm"
                    style={{ backgroundColor: `${labelColor}10`, color: labelColor }}
                  >
                    {labelName}
                  </motion.div>
                );
              })
            ) : (
              <span className="text-[9px] font-bold text-slate-400/50 uppercase tracking-widest flex items-center italic">
                # Sin etiquetas
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Subdivision 2: Metadata Footer */}
      <div className="mt-4 pt-4 border-t border-slate-200/40 flex items-center justify-between relative z-10">
        <div className="flex items-center space-x-3">
          <div className={`flex items-center px-2.5 py-1 rounded-lg ${priority.bg} ${priority.text} text-[9px] font-black uppercase tracking-widest border border-current/10`}>
             <span className="mr-1.5">{priority.icon}</span>
             {priority.label}
          </div>
          
          {task.dueDate && (
            <div className="flex items-center text-slate-500 text-[9px] font-black uppercase tracking-tighter bg-white/40 px-2.5 py-1 rounded-lg border border-white/50">
              <Calendar size={10} className="mr-2 opacity-50" />
              {new Date(task.dueDate).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isOverdue && <AlertCircle size={14} className="text-rose-500 animate-pulse" />}
          <div className="w-7 h-7 flex items-center justify-center rounded-xl bg-white/60 text-slate-300 group-hover:text-medellin-blue group-hover:bg-white group-hover:shadow-lg transition-all duration-500">
             <ChevronRight size={16} strokeWidth={3} />
          </div>
        </div>
      </div>

      {/* Modern Accent Line */}
      <div className={`absolute bottom-0 left-0 h-1.5 transition-all duration-700 opacity-0 group-hover:opacity-100 ${status.accent} w-0 group-hover:w-full`} />
    </motion.div>
  );
};

export default TaskCard;
