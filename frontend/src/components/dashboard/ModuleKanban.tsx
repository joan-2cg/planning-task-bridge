import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { 
  Loader2, AlertCircle, ChevronLeft, BarChart3, Zap, 
  Tag, Clock, Calendar, Hash, Flag
} from 'lucide-react';
import toast from 'react-hot-toast';

import { 
  planeService, 
  PlaneModule, 
  ModuleIssue, 
  ModuleStats,
  TaskByModule,
  Priority
} from '../../api/plane';
import TaskCard from './TaskCard';

interface ModuleKanbanProps {
  module: PlaneModule;
  onBack?: () => void;
  refreshTrigger?: number;
  initialTasks?: TaskByModule[];
}

const ModuleKanban: React.FC<ModuleKanbanProps> = ({ module, onBack, refreshTrigger, initialTasks }) => {
  const [tasks, setTasks] = useState<TaskByModule[]>(initialTasks || []);
  const [stats, setStats] = useState<ModuleStats | null>(null);
  const [loading, setLoading] = useState(!initialTasks);
  const [error, setError] = useState<string | null>(null);

  // Guard: Si el módulo es nulo (puede ocurrir durante transiciones rápidas), no renderizar nada pesado
  if (!module) return null;

  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      // If we have initialTasks, don't show the full-screen loader
      const hasPreviousData = tasks.length > 0 || (initialTasks && initialTasks.length > 0);
      
      try {
        if (!hasPreviousData) setLoading(true);
        setError(null);

        const [issuesData, statsData] = await Promise.all([
          planeService.getModuleIssues(module.id),
          planeService.getModuleStats(module.id)
        ]);

        if (!isMounted) return;

        // Optimize lookup with a Map
        const tasksMap = new Map(tasks.length > 0 ? tasks.map(t => [t.id, t]) : (initialTasks?.map(t => [t.id, t]) || []));
        
        // Map ModuleIssue to TaskByModule for consistency
        const mappedTasks: TaskByModule[] = issuesData.issues.map(issue => {
          const existingTask = tasksMap.get(issue.id);
          const hasNewLabels = issue.labels && issue.labels.length > 0;
          
          return {
            id: issue.id,
            sequenceId: issue.sequenceId,
            displayId: issue.displayId || issue.id,
            name: issue.name,
            priority: issue.priority as Priority,
            state: issue.state,
            stateId: '',
            statusGroup: issue.statusGroup,
            // Use new labels if present, otherwise preserve existing ones
            labels: hasNewLabels ? issue.labels : (existingTask?.labels || []),
            assignees: issue.assignees || [],
            updatedAt: issue.updatedAt,
            cycle: null, cycleId: null, startDate: null, dueDate: null
          };
        });

        setTasks(mappedTasks);
        setStats(statsData.stats);
      } catch (err) {
        if (!isMounted) return;
        console.error('🚀 [KANBAN] Sync Error:', err);
        // Only show error if we have absolutely no data to show
        if (!hasPreviousData && !tasks.length) {
          setError('Error al cargar los datos del módulo');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    init();
    return () => { isMounted = false; };
  }, [module.id, refreshTrigger, initialTasks]);

  if (loading && !tasks.length) {
    return (
      <div className="flex flex-col justify-center items-center h-[60vh]">
        <Loader2 size={40} className="animate-spin text-medellin-blue mb-4" />
        <p className="text-white/40 font-bold uppercase tracking-widest text-xs">Cargando Tablero...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96 bg-white rounded-2xl border-2 border-red-200 shadow-xl">
        <AlertCircle size={48} className="text-red-400 mb-4" />
        <p className="text-red-600 font-black uppercase tracking-tight">{error}</p>
      </div>
    );
  }

  // Priority Styles Minimalist
  const getPriorityInfo = (priority: string | null) => {
    const p = priority?.toLowerCase();
    switch (p) {
      case 'urgent': return { color: 'text-red-600', bg: 'bg-red-50', icon: <Flag size={10} className="fill-red-500" />, label: 'Urgente' };
      case 'high': return { color: 'text-orange-600', bg: 'bg-orange-50', icon: <Flag size={10} className="fill-orange-500" />, label: 'Alta' };
      case 'medium': return { color: 'text-blue-600', bg: 'bg-blue-50', icon: <Flag size={10} className="fill-blue-500" />, label: 'Media' };
      case 'low': return { color: 'text-green-600', bg: 'bg-green-50', icon: <Flag size={10} className="fill-green-500" />, label: 'Baja' };
      default: return { color: 'text-slate-400', bg: 'bg-slate-50', icon: <Flag size={10} />, label: 'Sin prioridad' };
    }
  };

  // Group tasks by exact statusGroup following the specific order requested
  const stateOrder = ['backlog', 'blocked', 'unstarted', 'started', 'review', 'completed', 'cancelled'];
  const groupedTasks: Record<string, TaskByModule[]> = {};

  stateOrder.forEach(state => {
    groupedTasks[state] = [];
  });

  tasks.forEach(task => {
    const sName = task.state.toUpperCase();
    let group = (task.statusGroup || 'backlog').toLowerCase();
    
    // Explicit mapping for specific groups
    if (sName.includes('REVIEW') || sName.includes('REVISIÓN')) {
       group = 'review';
       if (!groupedTasks['review']) groupedTasks['review'] = [];
    }
    if (sName.includes('BLOCK') || sName.includes('BLOQUEA') || group === 'blocked') {
       group = 'blocked';
       if (!groupedTasks['blocked']) groupedTasks['blocked'] = [];
    }
    if (group === 'unstarted' || sName.includes('PLANEADO')) {
       group = 'unstarted';
    }
    
    if (groupedTasks[group]) {
      groupedTasks[group].push(task);
    } else {
      if (!groupedTasks[group]) groupedTasks[group] = [];
      groupedTasks[group].push(task);
    }
  });

  const getStateLabel = (stateName: string) => {
    const labels: Record<string, string> = {
      'backlog': 'Backlog / Cola',
      'blocked': 'Bloqueadas',
      'unstarted': 'Planeado',
      'started': 'En Ejecución',
      'review': 'En Revisión',
      'completed': 'Certificado',
      'cancelled': 'Cancelado'
    };
    return labels[stateName.toLowerCase()] || stateName.toUpperCase();
  };

  const getColumnStyles = (state: string) => {
    const s = state.toLowerCase();
    switch (s) {
      case 'completed': case 'certified': return 'bg-emerald-50/40 border-emerald-100/50';
      case 'started': case 'progress': return 'bg-blue-50/40 border-blue-100/50';
      case 'review': return 'bg-purple-50/40 border-purple-100/50';
      case 'blocked': return 'bg-rose-50/40 border-rose-100/50';
      case 'unstarted': return 'bg-amber-50/40 border-amber-100/50';
      default: return 'bg-slate-50/40 border-slate-100/50';
    }
  };

  const activeColumns = [...new Set([...stateOrder, ...Object.keys(groupedTasks)])].filter(c => groupedTasks[c]?.length > 0 || stateOrder.includes(c));

  return (
    <div className="space-y-8">
      {/* Header Premium */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/60 shadow-xl overflow-hidden relative group">
        <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:opacity-10 transition-opacity">
           <BarChart3 size={120} />
        </div>
        
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-12">
          {onBack && (
            <motion.button
              whileHover={{ x: -4 }}
              onClick={onBack}
              className="flex items-center space-x-2 px-5 py-2.5 bg-slate-100 hover:bg-medellin-blue hover:text-white rounded-2xl transition-all self-start group/back border border-slate-200/50"
            >
              <ChevronLeft size={18} />
              <span className="text-[11px] font-black uppercase tracking-[0.15em]">Volver al Grid</span>
            </motion.button>
          )}
          <div className="flex-1">
            <h2 className="text-3xl font-black text-slate-900 tracking-tight mb-2 uppercase">{module.name}</h2>
            <div className="flex items-center gap-3">
               <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 text-medellin-blue text-[10px] font-black uppercase tracking-widest border border-blue-100">Certificación Medellín</span>
               <p className="text-slate-400 text-sm font-medium">{module.description || 'Seguimiento técnico y operativo de alto nivel.'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Mini Grid */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Universo Total', val: tasks.length, color: 'text-slate-900', bg: 'bg-white' },
            { label: 'Certificado', val: (groupedTasks['completed']?.length || 0), color: 'text-emerald-500', bg: 'bg-emerald-50/30' },
            { label: 'Ejecución', val: (groupedTasks['started']?.length || 0), color: 'text-blue-500', bg: 'bg-blue-50/30' },
            { label: 'Bloqueadas', val: (groupedTasks['blocked']?.length || 0), color: 'text-rose-500', bg: 'bg-rose-50/30' },
            { label: 'Tasa de Éxito', val: `${tasks.length > 0 ? Math.round(((groupedTasks['completed']?.length || 0) / tasks.length) * 100) : 0}%`, color: 'text-medellin-blue', bg: 'bg-blue-50/20' }
          ].map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              whileHover={{ y: -4, boxShadow: '0 10px 20px -10px rgba(0,0,0,0.1)' }}
              className={`p-5 rounded-3xl border border-slate-200/60 shadow-sm ${s.bg} transition-all duration-300`}
            >
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15rem]">{s.label}</p>
              <p className={`text-3xl font-black mt-2 tracking-tighter ${s.color}`}>{s.val}</p>
            </motion.div>
          ))}
        </div>
      )}

      {/* Kanban Board Area */}
      <div className="bg-slate-100/30 p-8 rounded-[3rem] border border-slate-200/50 overflow-hidden shadow-inner">
        <div className="flex gap-8 overflow-x-auto pb-6 custom-scrollbar snap-x">
          {activeColumns.map((state, stateIndex) => {
            const stateTasks = groupedTasks[state] || [];
            const colStyles = getColumnStyles(state);
            return (
              <div key={state} className={`flex-shrink-0 w-[320px] sm:w-[360px] snap-center flex flex-col min-h-[600px] rounded-[2.5rem] border p-6 ${colStyles} transition-colors duration-500 shadow-sm`}>
                {/* Column Header */}
                <div className="mb-6 flex items-center justify-between px-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${state === 'completed' ? 'bg-emerald-500' : state === 'started' ? 'bg-blue-400' : 'bg-slate-300'}`} />
                    <h3 className="font-black text-slate-800 text-[11px] uppercase tracking-[0.2rem]">
                      {getStateLabel(state)}
                    </h3>
                  </div>
                  <div className="flex items-center justify-center min-w-[24px] h-6 bg-white border border-slate-200 px-2 rounded-lg text-[10px] font-black text-slate-500 shadow-sm">
                    {stateTasks.length}
                  </div>
                </div>

                {/* Column Content */}
                <div className="space-y-5 flex-1 overflow-y-auto max-h-[75vh] pr-2 custom-scrollbar">
                    {(groupedTasks[state] || []).map((task, idx) => (
                      <motion.div
                        key={task.id}
                        layout
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ 
                          delay: idx * 0.03,
                          type: "spring",
                          stiffness: 100
                        }}
                      >
                        <TaskCard 
                          task={task} 
                          onClick={() => {/* Implement detail view if needed */}} 
                        />
                      </motion.div>
                    ))}
                    
                    {(groupedTasks[state] || []).length === 0 && (
                      <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-slate-200/50 rounded-[2rem] opacity-30">
                        <Zap size={24} className="text-slate-300" />
                      </div>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ModuleKanban;
