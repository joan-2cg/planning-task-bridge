import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, AlertCircle, Layers, CheckCircle2, ListTodo } from 'lucide-react';
import { ModuleWithTasks } from '../../api/plane';
import TaskCard from './TaskCard';

interface ModuleAccordionProps {
  modules: ModuleWithTasks[];
  onRefresh?: () => void;
  loading?: boolean;
}

const ModuleAccordion: React.FC<ModuleAccordionProps> = ({
  modules,
  onRefresh,
  loading = false,
}) => {
  const [expandedModule, setExpandedModule] = useState<string | null>(null);

  const toggleModule = (moduleId: string) => {
    setExpandedModule(expandedModule === moduleId ? null : moduleId);
  };

  return (
    <div className="space-y-6">
      {modules.map((module, mIdx) => (
        <motion.div
          key={module.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: mIdx * 0.08, type: "spring", stiffness: 100 }}
          className={`bg-white rounded-[2rem] border transition-all duration-500 overflow-hidden ${
            expandedModule === module.id 
              ? 'border-blue-200 shadow-2xl shadow-blue-500/10' 
              : 'border-slate-200/60 shadow-sm hover:border-slate-300 hover:shadow-md'
          }`}
        >
          {/* Module Header - High Precision Design */}
          <button
            onClick={() => toggleModule(module.id)}
            className={`w-full px-10 py-7 flex items-center justify-between transition-all duration-300 ${
              expandedModule === module.id ? 'bg-gradient-to-r from-blue-50/50 to-indigo-50/30' : 'hover:bg-slate-50/40'
            }`}
          >
            {/* Left Side: Module Info */}
            <div className="flex items-center space-x-6 flex-1 text-left">
              <div className={`p-4 rounded-2xl transition-all duration-500 ${
                expandedModule === module.id 
                  ? 'bg-medellin-blue text-white shadow-xl shadow-blue-500/30 scale-110' 
                  : 'bg-slate-100 text-slate-400 group-hover:bg-white transition-colors'
              }`}>
                <Layers size={22} strokeWidth={2.5} />
              </div>
 
              <div className="max-w-md">
                <h3 className={`text-lg font-black tracking-tight uppercase transition-colors duration-300 ${
                  expandedModule === module.id ? 'text-medellin-blue' : 'text-slate-900'
                }`}>
                  {module.name}
                </h3>
                {module.description && (
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.1em] mt-1 line-clamp-1 opacity-70">
                    {module.description}
                  </p>
                )}
              </div>
            </div>
 
            {/* Right Side: Metrics Minimalist */}
            <div className="flex items-center space-x-12">
              <div className="hidden md:flex items-center space-x-8">
                <div className="text-center group">
                  <p className="text-xl font-black text-slate-900 leading-none group-hover:scale-110 transition-transform">{module.totalIssues}</p>
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-1.5 overflow-hidden after:content-[''] after:block after:h-[1px] after:bg-blue-200 after:w-0 hover:after:w-full after:transition-all">Tareas</p>
                </div>
                <div className="text-center border-l border-slate-100 pl-8">
                  <p className="text-xl font-black text-emerald-500 leading-none">{module.completedIssues}</p>
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-1.5">Métricas</p>
                </div>
              </div>
 
              <div className="flex items-center space-x-6">
                <div className="text-right">
                  <div className="w-32 h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/50 p-[2px] shadow-inner">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${module.progressPercentage}%` }}
                      transition={{ duration: 1.5, ease: "circOut" }}
                      className={`h-full rounded-full bg-gradient-to-r ${
                        module.progressPercentage === 100 
                          ? 'from-emerald-400 to-emerald-600' 
                          : 'from-medellin-blue to-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.3)]'
                      }`}
                    />
                  </div>
                  <p className="text-[10px] font-black text-slate-900/60 mt-1.5 uppercase tracking-tighter">
                    {Math.round(module.progressPercentage)}% Eficiencia
                  </p>
                </div>
                
                <motion.div
                  animate={{ 
                    rotate: expandedModule === module.id ? 180 : 0,
                    scale: expandedModule === module.id ? 1.2 : 1
                  }}
                  transition={{ duration: 0.5, type: "spring" }}
                  className={`p-2 rounded-full ${expandedModule === module.id ? 'text-medellin-blue bg-blue-100/50' : 'text-slate-300'}`}
                >
                  <ChevronDown size={22} strokeWidth={3} />
                </motion.div>
              </div>
            </div>
          </button>
 
          {/* Module Tasks - Dynamic Staggered Entrance */}
          <AnimatePresence>
            {expandedModule === module.id && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                className="border-t border-slate-100 bg-gradient-to-b from-slate-50/30 to-white overflow-hidden"
              >
                <div className="px-10 py-12">
                  <div className="flex items-center justify-between mb-10">
                    <div className="flex items-center space-x-3">
                      <div className="w-1.5 h-6 bg-medellin-blue rounded-full" />
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest">
                        Hoja de Ruta del Módulo
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-1.5 bg-blue-50/50 rounded-full border border-blue-100/50">
                       <span className="text-[10px] font-black text-medellin-blue uppercase tracking-tighter">
                         {module.tasks?.length || 0} Tareas Activas
                       </span>
                    </div>
                  </div>

                  {module.tasks && module.tasks.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-8">
                      {module.tasks.map((task, tIdx) => (
                        <motion.div
                          key={task.id}
                          initial={{ opacity: 0, y: 30, scale: 0.9 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ 
                            delay: 0.05 * tIdx,
                            duration: 0.5,
                            type: "spring",
                            stiffness: 120,
                            damping: 12
                          }}
                        >
                          <TaskCard task={task} />
                        </motion.div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-white/40 rounded-[3rem] border border-dashed border-slate-200/60 shadow-inner group/empty">
                      <div className="p-8 bg-slate-50 rounded-full mb-6 group-hover/empty:scale-110 transition-transform duration-500">
                        <ListTodo size={54} strokeWidth={1} className="opacity-10 text-slate-900" />
                      </div>
                      <p className="text-[12px] font-black uppercase tracking-[0.3em] text-slate-400/50">
                        Sin tareas registradas en este nivel
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}

      {modules.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 text-slate-300">
          <AlertCircle size={48} strokeWidth={1} className="mb-4 opacity-20" />
          <p className="text-sm font-black uppercase tracking-[0.2em]">No se detectaron módulos legales</p>
        </div>
      )}
    </div>
  );
};

export default ModuleAccordion;
