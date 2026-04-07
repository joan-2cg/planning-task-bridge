import React from 'react';
import { motion } from 'framer-motion';
import { 
  Calendar, Tag, User, AlertCircle, 
  Flag, CheckCircle2, Clock, PlayCircle, 
  Hash, Layers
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
      return { bg: 'bg-red-500/10', text: 'text-red-600', border: 'border-red-200', icon: <Flag size={12} className="text-red-500" />, label: 'Urgente' };
    case 'high':
      return { bg: 'bg-orange-500/10', text: 'text-orange-600', border: 'border-orange-200', icon: <Flag size={12} className="text-orange-500" />, label: 'Alta' };
    case 'medium':
      return { bg: 'bg-blue-500/10', text: 'text-blue-600', border: 'border-blue-200', icon: <Flag size={12} className="text-blue-500" />, label: 'Media' };
    case 'low':
      return { bg: 'bg-green-500/10', text: 'text-green-600', border: 'border-green-200', icon: <Flag size={12} className="text-green-500" />, label: 'Baja' };
    default:
      return { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-200', icon: <Flag size={12} className="text-slate-400" />, label: 'Sin prioridad' };
  }
};

const getStatusStyles = (state: string) => {
  const s = state.toLowerCase();
  if (s.includes('progress') || s.includes('ejecución')) 
    return { bg: 'bg-blue-500', text: 'text-white', icon: <PlayCircle size={12} /> };
  if (s.includes('certified') || s.includes('completed') || s.includes('terminado')) 
    return { bg: 'bg-green-600', text: 'text-white', icon: <CheckCircle2 size={12} /> };
  if (s.includes('backlog') || s.includes('pendiente')) 
    return { bg: 'bg-slate-500', text: 'text-white', icon: <Clock size={12} /> };
  if (s.includes('review') || s.includes('revisión')) 
    return { bg: 'bg-purple-600', text: 'text-white', icon: <AlertCircle size={12} /> };
  return { bg: 'bg-slate-400', text: 'text-white', icon: <Layers size={12} /> };
};

const TaskCard: React.FC<TaskCardProps> = ({ task, onClick }) => {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.state !== 'Completed';
  const priority = getPriorityStyles(task.priority);
  const status = getStatusStyles(task.state);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5, shadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }}
      onClick={onClick}
      className={`group relative p-5 rounded-2xl border-2 transition-all duration-300 cursor-pointer ${
        isOverdue
          ? 'border-red-500/30 bg-red-50/50 hover:bg-red-50'
          : 'border-slate-200/60 bg-white shadow-sm hover:border-premium-blue/30'
      }`}
    >
      {/* Background Decor */}
      <div className="absolute top-0 right-0 p-4 opacity-[0.03] group-hover:opacity-[0.07] transition-opacity">
        <Hash size={64} />
      </div>

      {/* Header: ID + Overdue Indicator */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <div className="flex items-center bg-premium-blue/10 text-premium-blue px-2.5 py-1 rounded-lg border border-premium-blue/20">
            <Hash size={12} className="mr-1" />
            <span className="text-xs font-black tracking-tight">{task.displayId}</span>
          </div>
          {isOverdue && (
            <div className="flex items-center bg-red-100 text-red-600 px-2 py-0.5 rounded text-[10px] font-bold uppercase animate-pulse">
              <AlertCircle size={10} className="mr-1" />
              Retrasada
            </div>
          )}
        </div>
      </div>

      {/* Title */}
      <h4 className="text-base font-bold text-slate-800 mb-4 line-clamp-2 leading-snug group-hover:text-premium-blue transition-colors">
        {task.name}
      </h4>

      {/* Metadata Pills */}
      <div className="flex flex-wrap gap-2 mb-5">
        {/* Priority */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wider ${priority.bg} ${priority.text} ${priority.border}`}>
          {priority.icon}
          <span>{priority.label}</span>
        </div>

        {/* Cycle/Sprint */}
        {task.cycle && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-purple-100 bg-purple-50 text-purple-600 text-[10px] font-bold uppercase tracking-wider">
            <Layers size={10} />
            <span>{task.cycle}</span>
          </div>
        )}
      </div>

      {/* Dates & Assignees Layer */}
      <div className="flex flex-col space-y-3 mb-5">
        {(task.startDate || task.dueDate) && (
          <div className="flex items-center gap-4 text-[11px] text-slate-500 font-medium">
            {task.startDate && (
              <div className="flex items-center gap-1.5">
                <Calendar size={13} className="text-slate-400" />
                <span className="opacity-70">Inicio:</span>
                <span className="text-slate-700">{new Date(task.startDate).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}</span>
              </div>
            )}
            {task.dueDate && (
              <div className="flex items-center gap-1.5">
                <Calendar size={13} className="text-slate-400" />
                <span className="opacity-70">Entrega:</span>
                <span className={`font-bold ${isOverdue ? 'text-red-600' : 'text-slate-700'}`}>
                  {new Date(task.dueDate).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Labels if any */}
        {task.labels && task.labels.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {task.labels.slice(0, 3).map((label, idx) => (
              <div key={idx} className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[9px] font-bold uppercase tracking-tighter border border-slate-200/50">
                <Tag size={10} />
                {label}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Assignees & State Badge */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <div className="flex items-center group/assignees">
          {task.assignees && task.assignees.length > 0 ? (
            <div className="flex -space-x-2">
              {task.assignees.slice(0, 3).map((assignee, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-br from-premium-blue to-blue-700 text-white text-[10px] font-black border-2 border-white shadow-sm ring-premium-blue/10 hover:ring-4 transition-all"
                  title={assignee}
                >
                  {assignee.charAt(0).toUpperCase()}
                </div>
              ))}
              {task.assignees.length > 3 && (
                <div className="flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold border-2 border-white shadow-sm">
                  +{task.assignees.length - 3}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center text-[10px] font-bold text-slate-400 italic">
              <User size={12} className="mr-1.5 opacity-50" />
              Sin asignar
            </div>
          )}
        </div>

        {/* State Badge */}
        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-sm ${status.bg} ${status.text}`}>
          {status.icon}
          <span>{task.state}</span>
        </div>
      </div>
    </motion.div>
  );
};

export default TaskCard;
