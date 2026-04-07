import React from 'react';
import { motion } from 'framer-motion';
import { 
  AlertCircle, Clock, User, Tag, ArrowRight, 
  XCircle, CheckCircle2, PlayCircle, HelpCircle, Search 
} from 'lucide-react';
import { KanbanBoardData, KanbanIssue } from '../../api/plane';

interface KanbanBoardProps {
  data: KanbanBoardData | null;
  loading: boolean;
}

/**
 * CONFIGURACIÓN DE ESTILOS PROFESIONALES (Patrón de Consistencia)
 * Define la identidad visual de cada columna del Kanban.
 */
const COLUMN_CONFIG: Record<string, { 
  bg: string, 
  border: string, 
  accent: string, 
  icon: any, 
  label: string 
}> = {
  backlog: {
    bg: 'bg-slate-50/80',
    border: 'border-slate-200',
    accent: 'text-slate-500',
    icon: Clock,
    label: 'Cola de Trabajo'
  },
  blocked: {
    bg: 'bg-red-50/80',
    border: 'border-red-200',
    accent: 'text-red-600',
    icon: AlertCircle,
    label: 'Bloqueado'
  },
  planned: {
    bg: 'bg-blue-50/80',
    border: 'border-blue-200',
    accent: 'text-blue-600',
    icon: HelpCircle,
    label: 'Planeado'
  },
  in_progress: {
    bg: 'bg-yellow-50/80',
    border: 'border-yellow-200',
    accent: 'text-yellow-600',
    icon: PlayCircle,
    label: 'En Ejecución'
  },
  in_review: {
    bg: 'bg-purple-50/80',
    border: 'border-purple-200',
    accent: 'text-purple-600',
    icon: Search,
    label: 'En Revisión'
  },
  certified: {
    bg: 'bg-green-50/80',
    border: 'border-green-200',
    accent: 'text-green-600',
    icon: CheckCircle2,
    label: 'Certificado'
  },
  cancelled: {
    bg: 'bg-orange-50/80',
    border: 'border-orange-200',
    accent: 'text-orange-600',
    icon: XCircle,
    label: 'Cancelado'
  }
};

const KanbanBoard: React.FC<KanbanBoardProps> = ({ data, loading }) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-7 gap-4 mt-4 overflow-x-auto pb-4">
        {Object.keys(COLUMN_CONFIG).map((key) => (
          <div key={key} className="min-w-[280px] bg-slate-50/50 rounded-2xl p-4 h-80 animate-pulse border border-slate-100"></div>
        ))}
      </div>
    );
  }

  if (!data) return null;

  // Mapeo de datos para iteración consistente
  const columns = [
    { id: 'backlog', issues: data.backlog },
    { id: 'blocked', issues: data.blocked },
    { id: 'planned', issues: data.planned },
    { id: 'in_progress', issues: data.inProgress },
    { id: 'in_review', issues: data.inReview },
    { id: 'certified', issues: data.certified },
    { id: 'cancelled', issues: data.cancelled }
  ];

  return (
    <div className="relative">
      <div className="absolute right-0 top-1/2 -translate-y-1/2 z-10 pointer-events-none opacity-20 hidden xl:block">
        <ArrowRight size={32} className="text-slate-400 animate-bounce-x" />
      </div>
      
      <div className="flex overflow-x-auto gap-5 pb-8 pt-2 px-1 custom-scrollbar-horizontal snap-x">
        {columns.map((col) => {
          const config = COLUMN_CONFIG[col.id];
          const Icon = config.icon;

          return (
            <div 
              key={col.id} 
              className={`flex flex-col h-full min-h-[550px] min-w-[300px] p-4 rounded-3xl ${config.bg} border-2 ${config.border} shadow-sm transition-all duration-300`}
            >
              {/* Header de Columna */}
              <div className="flex items-center justify-between mb-5 px-1">
                <div className="flex items-center space-x-2">
                  <div className={`p-1.5 rounded-lg bg-white shadow-sm ${config.accent}`}>
                    <Icon size={16} strokeWidth={2.5} />
                  </div>
                  <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest">
                    {config.label}
                  </h4>
                </div>
                <span className="bg-white px-2.5 py-1 text-slate-500 text-[10px] font-black rounded-full shadow-sm border border-slate-100">
                  {col.issues.length}
                </span>
              </div>

              {/* Lista de Tareas */}
              <div className="space-y-4 flex-1 overflow-y-auto max-h-[700px] pr-1 custom-scrollbar scroll-smooth">
                {col.issues.length === 0 ? (
                  <div className="h-32 bg-white/30 border-2 border-dashed border-slate-200/50 rounded-2xl flex flex-col items-center justify-center text-slate-400">
                    <p className="text-[9px] font-bold uppercase tracking-tighter opacity-60">Sin actividades</p>
                  </div>
                ) : (
                  col.issues.map((issue) => (
                    <motion.div
                      key={issue.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -4, scale: 1.02 }}
                      className={`bg-white p-4 rounded-2xl border-b-4 border-slate-100 shadow-sm hover:shadow-xl transition-all cursor-default group relative overflow-hidden`}
                    >
                      {/* Indicador de Bloqueo Lateral */}
                      {col.id === 'blocked' && <div className="absolute top-0 left-0 w-1.5 h-full bg-red-500"></div>}
                      
                      <div className="flex justify-between items-start mb-3">
                        <span className="text-[9px] font-black text-medellin-blue bg-blue-50 px-2.5 py-1 rounded-lg flex items-center">
                          {issue.displayId}
                        </span>
                        {issue.priority && (
                          <span className={`text-[8px] font-black px-2 py-1 rounded-lg uppercase tracking-wider ${
                            issue.priority.toLowerCase() === 'urgent' ? 'bg-red-600 text-white' :
                            issue.priority.toLowerCase() === 'high' ? 'bg-orange-500 text-white' :
                            issue.priority.toLowerCase() === 'medium' ? 'bg-blue-500 text-white' :
                            issue.priority.toLowerCase() === 'none' ? 'bg-slate-100 text-slate-500' :
                            'bg-slate-400 text-white'
                          }`}>
                            {issue.priority.toLowerCase() === 'none' ? 'Sin prioridad' : issue.priority}
                          </span>
                        )}
                      </div>

                      <h5 className="text-xs font-extrabold text-slate-800 leading-normal mb-4 group-hover:text-medellin-blue transition-colors line-clamp-3">
                        {issue.name}
                      </h5>

                      {/* Etiquetas con estilo Plane */}
                      <div className="flex flex-wrap gap-1.5 mb-5">
                        {issue.labels.length > 0 ? (
                          issue.labels.slice(0, 3).map((label, idx) => (
                            <span 
                              key={idx} 
                              style={{ backgroundColor: `${label.color}15`, color: label.color }}
                              className="flex items-center text-[8px] font-black px-2 py-0.5 rounded-md uppercase tracking-tighter border border-current/20"
                            >
                              {label.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-[8px] text-slate-300 font-bold uppercase tracking-tighter">Sin etiquetas</span>
                        )}
                      </div>

                      {/* Footer de Tarjeta */}
                      <div className="flex justify-between items-center pt-4 border-t border-slate-50">
                        <div className="flex -space-x-2">
                          {issue.assignees.length > 0 ? (
                            issue.assignees.slice(0, 3).map((name, idx) => (
                              <div 
                                key={idx}
                                title={name}
                                className="h-7 w-7 rounded-full bg-gradient-to-br from-slate-50 to-slate-200 border-2 border-white flex items-center justify-center text-[10px] font-black text-slate-700 shadow-sm"
                              >
                                {name.charAt(0)}
                              </div>
                            ))
                          ) : (
                            <div className="h-7 w-7 rounded-full bg-slate-50 border-2 border-white flex items-center justify-center text-slate-300 shadow-inner">
                              <User size={12} />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-end">
                          <div className="text-[9px] font-black text-slate-400 flex items-center uppercase tracking-tighter bg-slate-50 px-2 py-0.5 rounded-md">
                            <Clock size={10} className="mr-1 opacity-50" />
                            {new Date(issue.updatedAt).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default KanbanBoard;
