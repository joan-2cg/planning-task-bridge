import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, AlertCircle } from 'lucide-react';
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
    <div className="space-y-3">
      {modules.map((module) => (
        <motion.div
          key={module.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-lg border-2 border-slate-200 overflow-hidden"
        >
          {/* Module Header - Always Visible */}
          <button
            onClick={() => toggleModule(module.id)}
            className="w-full px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
          >
            {/* Left Side: Module Info */}
            <div className="flex items-center space-x-4 flex-1 text-left">
              <motion.div
                animate={{ rotate: expandedModule === module.id ? 180 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <ChevronDown size={20} className="text-blue-600" />
              </motion.div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">{module.name}</h3>
                {module.description && (
                  <p className="text-sm text-slate-500">{module.description}</p>
                )}
              </div>
            </div>

            {/* Right Side: Stats */}
            <div className="flex items-center space-x-6 text-right">
              <div>
                <p className="text-2xl font-black text-blue-600">
                  {module.totalIssues}
                </p>
                <p className="text-xs font-semibold text-slate-600 uppercase">Tareas</p>
              </div>

              <div>
                <p className="text-2xl font-black text-green-600">
                  {module.completedIssues}
                </p>
                <p className="text-xs font-semibold text-slate-600 uppercase">Completadas</p>
              </div>

              <div className="text-right">
                <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${module.progressPercentage}%` }}
                    transition={{ duration: 0.5 }}
                    className="h-full bg-gradient-to-r from-green-400 to-green-600"
                  />
                </div>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {Math.round(module.progressPercentage)}%
                </p>
              </div>
            </div>
          </button>

          {/* Module Tasks - Expandable */}
          <AnimatePresence>
            {expandedModule === module.id && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="border-t-2 border-slate-200 p-6 bg-slate-50"
              >
                {module.tasks && module.tasks.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {module.tasks.map((task) => (
                      <TaskCard key={task.id} task={task} />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-slate-500">
                    <AlertCircle size={40} className="mb-2 text-slate-300" />
                    <p className="font-semibold">No hay tareas en este módulo</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}

      {modules.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-slate-500">
          <AlertCircle size={48} className="mb-4 text-slate-300" />
          <p className="text-lg font-semibold">No se encontraron módulos</p>
        </div>
      )}
    </div>
  );
};

export default ModuleAccordion;
