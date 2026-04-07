import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Layout, Loader2, AlertCircle, ExternalLink } from 'lucide-react';
import { PlaneStats, KanbanBoardData, planeService } from '../../api/plane';
import KanbanBoard from './KanbanBoard';

interface ModuleProgressProps {
  stats: PlaneStats | null;
  loading: boolean;
}

const ModuleProgress: React.FC<ModuleProgressProps> = ({ stats, loading }) => {
  const [expandedModule, setExpandedModule] = useState<string | null>(null);
  const [kanbanData, setKanbanData] = useState<KanbanBoardData | null>(null);
  const [kanbanLoading, setKanbanLoading] = useState(false);

  const toggleModule = async (moduleName: string) => {
    if (expandedModule === moduleName) {
      setExpandedModule(null);
      return;
    }

    setExpandedModule(moduleName);
    setKanbanLoading(true);
    setKanbanData(null); // Reset data when opening new module
    try {
      const data = await planeService.getKanbanBoard(moduleName);
      setKanbanData(data);
    } catch (error) {
      console.error('Error fetching kanban data:', error);
      // Data remains null, which will show error UI
    } finally {
      setKanbanLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm animate-pulse h-64"></div>
    );
  }

  if (!stats || !stats.moduleStats) return null;

  const getStatusColor = (percentage: number) => {
    if (percentage === 100) return 'bg-green-100 text-green-700 border-green-200';
    if (percentage > 70) return 'bg-blue-100 text-blue-700 border-blue-200';
    if (percentage > 30) return 'bg-amber-100 text-amber-700 border-amber-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col transition-all duration-300">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-sm font-black text-slate-500 uppercase tracking-widest flex items-center">
          <Layout size={18} className="mr-2 text-medellin-blue" />
          Avance por Módulo de Gestión
        </h3>
        <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-400">
          <span className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></span>
          <span>Sincronizado con Plane</span>
        </div>
      </div>
      
      <div className="space-y-4">
        {stats.moduleStats.map((mod, idx) => (
          <div 
            key={mod.name} 
            className={`border rounded-xl transition-all ${
              expandedModule === mod.name 
                ? 'border-blue-300 bg-white shadow-md ring-1 ring-blue-100' 
                : 'border-slate-100 hover:border-slate-300'
            }`}
          >
            <button 
              onClick={() => toggleModule(mod.name)}
              className="w-full p-4 flex flex-col space-y-3 text-left"
            >
              <div className="flex justify-between items-center w-full">
                <div className="flex items-center space-x-3">
                  <div className={`p-2 rounded-lg ${expandedModule === mod.name ? 'bg-medellin-blue text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Layout size={14} />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-800">{mod.name}</span>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">
                      {mod.completedIssues} de {mod.totalIssues} tareas completadas
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-6">
                  <div className="text-right hidden sm:block">
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border block mb-1 ${getStatusColor(mod.progressPercentage)}`}>
                      {mod.progressPercentage === 100 ? 'CERTIFICADO' : 
                       mod.progressPercentage > 0 ? 'EN EJECUCIÓN' : 'PENDIENTE'}
                    </span>
                    <span className="text-lg font-black text-medellin-blue">{mod.progressPercentage}%</span>
                  </div>
                  
                  <div className={`
                    flex items-center space-x-2 px-4 py-2 rounded-xl font-bold text-xs transition-all
                    ${expandedModule === mod.name 
                      ? 'bg-slate-800 text-white shadow-lg shadow-slate-200' 
                      : 'bg-white text-medellin-blue border-2 border-slate-100 hover:border-medellin-blue hover:bg-blue-50'
                    }
                  `}>
                    <span>{expandedModule === mod.name ? 'ADJUNTAR' : 'VER TABLERO'}</span>
                    {expandedModule === mod.name ? <ChevronUp size={16} /> : <ExternalLink size={14} />}
                  </div>
                </div>
              </div>
              
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${mod.progressPercentage}%` }}
                  transition={{ duration: 1.2, ease: "easeOut", delay: idx * 0.1 }}
                  className={`h-full rounded-full bg-gradient-to-r from-blue-500 to-medellin-blue shadow-sm`}
                />
              </div>
            </button>

            <AnimatePresence>
              {expandedModule === mod.name && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-8 border-t border-slate-100 mt-2">
                    {kanbanLoading ? (
                      <div className="flex flex-col items-center justify-center py-20 space-y-4">
                        <Loader2 className="w-10 h-10 text-medellin-blue animate-spin" />
                        <p className="text-sm font-bold text-slate-400 animate-pulse uppercase tracking-widest">
                          Cargando tablero en tiempo real...
                        </p>
                      </div>
                    ) : kanbanData ? (
                      <div className="mt-4">
                        <div className="flex items-center space-x-2 mb-6 text-slate-400">
                          <Layout size={14} />
                          <span className="text-[10px] font-bold uppercase tracking-widest">Vista de Kanban: {mod.name}</span>
                        </div>
                        <KanbanBoard data={kanbanData} loading={false} />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-16 text-center space-y-3 bg-red-50/50 rounded-xl mt-4 border border-red-100">
                        <AlertCircle className="w-10 h-10 text-red-500" />
                        <div>
                          <p className="text-sm font-bold text-red-700">Error al conectar con Plane</p>
                          <p className="text-xs text-red-500">La petición tardó demasiado o el servidor no respondió.</p>
                        </div>
                        <button 
                          onClick={(e) => { e.stopPropagation(); toggleModule(mod.name); }}
                          className="px-6 py-2 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 transition-all shadow-md active:scale-95"
                        >
                          REINTENTAR AHORA
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ModuleProgress;
