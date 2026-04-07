import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, AlertCircle, ChevronLeft, BarChart3, Zap } from 'lucide-react';
import toast from 'react-hot-toast';

import { planeService, PlaneModule, ModuleIssue, ModuleStats } from '../../api/plane';

interface ModuleKanbanProps {
  module: PlaneModule;
  onBack?: () => void;
}

const ModuleKanban: React.FC<ModuleKanbanProps> = ({ module, onBack }) => {
  const [issues, setIssues] = useState<ModuleIssue[]>([]);
  const [stats, setStats] = useState<ModuleStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadModuleData();
  }, [module.id]);

  const loadModuleData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [issuesData, statsData] = await Promise.all([
        planeService.getModuleIssues(module.id),
        planeService.getModuleStats(module.id)
      ]);

      setIssues(issuesData.issues);
      setStats(statsData.stats);
    } catch (err) {
      console.error('Error loading module data:', err);
      setError('Error al cargar los datos del módulo');
      toast.error('Error cargando módulo');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 size={32} className="animate-spin text-medellin-blue" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96 bg-white rounded-2xl border-2 border-red-200">
        <AlertCircle size={48} className="text-red-400 mb-4" />
        <p className="text-red-600 font-semibold">{error}</p>
      </div>
    );
  }

  // Priority color mapping
  const getPriorityColor = (priority: string | null) => {
    if (priority === 'urgent') return 'bg-red-100 text-red-700';
    if (priority === 'high') return 'bg-orange-100 text-orange-700';
    if (priority === 'medium') return 'bg-yellow-100 text-yellow-700';
    if (priority === 'low') return 'bg-green-100 text-green-700';
    return 'bg-slate-100 text-slate-700';
  };

  // State display names in Spanish
  const getStateLabel = (stateName: string) => {
    const labels: Record<string, string> = {
      'BACKLOG': '📋 Pendiente',
      'BLOCKED': '🚧 Bloqueado',
      'PLANNED': '🎯 Planeado',
      'IN PROGRESS': '⚙️ En Progreso',
      'IN REVIEW': '👀 En Revisión',
      'CERTIFIED': '✅ Certificado',
      'CANCELLED': '❌ Cancelado'
    };
    return labels[stateName] || stateName;
  };

  // Group issues by exact state name
  const stateOrder = ['BACKLOG', 'BLOCKED', 'PLANNED', 'IN PROGRESS', 'IN REVIEW', 'CERTIFIED', 'CANCELLED'];
  const groupedIssues: Record<string, ModuleIssue[]> = {};

  // Initialize with empty arrays to keep order
  stateOrder.forEach(state => {
    groupedIssues[state] = [];
  });

  issues.forEach(issue => {
    const sName = issue.state.toUpperCase();
    if (groupedIssues[sName]) {
      groupedIssues[sName].push(issue);
    } else {
      // Catch-all for extra unexpected states
      if (!groupedIssues[sName]) groupedIssues[sName] = [];
      groupedIssues[sName].push(issue);
    }
  });

  // Unique columns in case there are extras
  const activeColumns = [...new Set([...stateOrder, ...Object.keys(groupedIssues)])];

  return (
    <div className="space-y-6">
      {/* Header with Back Button */}
      <div className="bg-gradient-to-r from-medellin-blue to-medellin-blue-light p-6 rounded-2xl text-white">
        <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-16 mb-2">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center space-x-2 px-4 py-2 hover:bg-white/10 rounded-xl transition-all self-start shrink-0 group border border-white/10"
            >
              <ChevronLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
              <span className="text-xs font-black uppercase tracking-[0.2em]">Volver</span>
            </button>
          )}
          <div className="flex-1">
            <h2 className="text-3xl font-black mb-1 tracking-tight">{module.name}</h2>
            <p className="text-blue-100/70 text-sm font-medium">{module.description || 'Módulo de gestión operativa'}</p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0 }}
            className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm"
          >
            <p className="text-xs font-bold text-slate-600 uppercase">Total</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm"
          >
            <p className="text-xs font-bold text-slate-600 uppercase">Completadas</p>
            <p className="text-2xl font-black text-green-600 mt-1">{stats.completed}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm"
          >
            <p className="text-xs font-bold text-slate-600 uppercase">En Progreso</p>
            <p className="text-2xl font-black text-blue-600 mt-1">{stats.inProgress}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm"
          >
            <p className="text-xs font-bold text-slate-600 uppercase">Bloqueadas</p>
            <p className="text-2xl font-black text-red-600 mt-1">{stats.blocked}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm"
          >
            <p className="text-xs font-bold text-slate-600 uppercase">Avance</p>
            <p className="text-2xl font-black text-medellin-blue mt-1">
              {Math.round(stats.progressPercentage)}%
            </p>
          </motion.div>
        </div>
      )}

      {/* Kanban Board */}
      {issues.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-96 bg-white rounded-2xl border-2 border-dashed border-slate-200">
          <AlertCircle size={48} className="text-slate-300 mb-4" />
          <p className="text-slate-500 font-semibold">No hay tareas en este módulo</p>
        </div>
      ) : (
        <div className="bg-slate-50 p-4 sm:p-6 rounded-2xl border border-slate-200">
          {/* Live Indicator */}
          <div className="mb-6 flex items-center space-x-2 text-sm font-bold text-slate-600">
            <div className="flex items-center space-x-2">
              <Zap size={16} className="text-yellow-500 animate-pulse" />
              <span>Actualizado en tiempo real</span>
            </div>
          </div>

          {/* Kanban Columns */}
          <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory">
            {activeColumns.map((state, stateIndex) => {
              const stateIssues = groupedIssues[state] || [];
              return (
                <motion.div
                  key={state}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: stateIndex * 0.05 }}
                  className="flex-shrink-0 w-[280px] sm:w-[320px] snap-center bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col"
                >
                  {/* Column Header */}
                  <div className="mb-4">
                    <h3 className="font-bold text-slate-900 text-sm flex items-center justify-between">
                      <span>{getStateLabel(state)}</span>
                      <span className="text-xs bg-slate-100 px-2.5 py-1 rounded font-bold text-slate-600">
                        {stateIssues.length}
                      </span>
                    </h3>
                  </div>

                  {/* Column Content */}
                  <div className="space-y-3 flex-1 overflow-y-auto max-h-[65vh] pr-1 custom-scrollbar">
                    {stateIssues.length === 0 ? (
                      <div className="flex items-center justify-center h-24 text-slate-400 text-xs font-semibold opacity-60">
                        Sin tareas
                      </div>
                    ) : (
                      stateIssues.map((issue) => (
                        <motion.div
                          key={issue.id}
                          layout
                          whileHover={{ y: -2, shadow: '0 8px 16px rgba(0,0,0,0.1)' }}
                          className="p-3 bg-slate-50 rounded-lg border border-slate-200 hover:border-slate-300 transition-all cursor-pointer group"
                        >
                          {/* Issue ID */}
                          <p className="text-xs font-bold text-slate-500 uppercase tracking-tighter">
                            {issue.displayId || issue.id}
                          </p>

                          {/* Issue Name */}
                          <p className="text-sm font-semibold text-slate-900 mt-1.5 line-clamp-2 group-hover:text-medellin-blue transition-colors">
                            {issue.name}
                          </p>

                          {/* Issue Footer */}
                          <div className="flex items-center justify-between mt-2.5 text-xs">
                            {/* Priority Badge */}
                            <span className={`px-2 py-0.5 rounded font-bold whitespace-nowrap ${getPriorityColor(issue.priority)
                              }`}>
                              {(!issue.priority || issue.priority.toLowerCase() === 'none') ? 'Sin prioridad' : issue.priority.charAt(0).toUpperCase() + issue.priority.slice(1)}
                            </span>

                            {/* Assignees Count */}
                            {issue.assignees.length > 0 && (
                              <span className="text-slate-500 font-semibold">
                                👤 {issue.assignees.length}
                              </span>
                            )}
                          </div>

                          {/* Updated Date */}
                          <p className="text-xs text-slate-400 mt-2">
                            {issue.updatedAt ? new Date(issue.updatedAt).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' }) : 'Sin fecha'}
                          </p>
                        </motion.div>
                      ))
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default ModuleKanban;
