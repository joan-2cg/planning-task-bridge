import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, Filter, RefreshCw, Loader2, AlertCircle, TrendingUp,
  Grid3x3, LayoutGrid, ArrowLeft
} from 'lucide-react';
import toast from 'react-hot-toast';

import { planeService, PlaneModule, ModuleWithTasks } from '../api/plane';
import ModuleCard from './dashboard/ModuleCard';
import ModuleKanban from './dashboard/ModuleKanban';
import TaskCard from './dashboard/TaskCard';
import TasksFilterBar from './dashboard/TasksFilterBar';
import ModuleAccordion from './dashboard/ModuleAccordion';

const ModulesPage = () => {
  // STATE
  const [modules, setModules] = useState<PlaneModule[]>([]);
  const [filteredModules, setFilteredModules] = useState<PlaneModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  
  const [selectedModule, setSelectedModule] = useState<PlaneModule | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'kanban' | 'tasks'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'in_progress' | 'pending'>('all');
  
  // NEW STATE FOR TASKS VIEW
  const [tasksByModule, setTasksByModule] = useState<ModuleWithTasks[]>([]);
  const [taskFilters, setTaskFilters] = useState({
    priority: '',
    cycleId: '',
    label: ''
  });
  
  // LOAD MODULES
  const fetchModules = async () => {
    try {
      setLoading(true);
      const data = await planeService.getModules();
      // Descending sort (100% first) - Explicit and Robust
      const sorted = [...data].sort((a, b) => {
        const pctA = Number(a.progressPercentage || 0);
        const pctB = Number(b.progressPercentage || 0);
        if (pctB !== pctA) return pctB - pctA;
        return a.name.localeCompare(b.name);
      });
      setModules(sorted);
      applyFilters(sorted, filterStatus, searchQuery);
    } catch (error) {
      console.error('Error fetching modules:', error);
      toast.error('Error al cargar los módulos');
    } finally {
      setLoading(false);
    }
  };

  // LOAD TASKS BY MODULE
  const fetchTasksByModule = async () => {
    try {
      setLoading(true);
      
      let data: ModuleWithTasks[] = [];
      if (Object.values(taskFilters).some(v => v !== '')) {
        data = await planeService.getTasksFiltered(taskFilters);
      } else {
        data = await planeService.getTasksByModule();
      }
      // Descending sort (100% first) - Explicit and Robust
      const sorted = [...data].sort((a, b) => {
        const pctA = Number(a.progressPercentage || 0);
        const pctB = Number(b.progressPercentage || 0);
        if (pctB !== pctA) return pctB - pctA;
        return a.name.localeCompare(b.name);
      });
      setTasksByModule(sorted);
    } catch (error) {
      console.error('Error fetching tasks by module:', error);
      toast.error('Error cargando tareas');
    } finally {
      setLoading(false);
    }
  };
  
  // APPLY FILTERS
  const applyFilters = (
    data: PlaneModule[],
    status: string,
    query: string
  ) => {
    let filtered = data;
    
    // Filter by status
    if (status === 'completed') {
      filtered = filtered.filter(m => m.progressPercentage === 100);
    } else if (status === 'in_progress') {
      filtered = filtered.filter(m => m.progressPercentage > 0 && m.progressPercentage < 100);
    } else if (status === 'pending') {
      filtered = filtered.filter(m => m.progressPercentage === 0);
    }
    
    // Filter by search
    if (query.trim()) {
      filtered = filtered.filter(m =>
        m.name.toLowerCase().includes(query.toLowerCase()) ||
        m.description?.toLowerCase().includes(query.toLowerCase())
      );
    }
    
    // Always sort by progress (descending) - Immutable and Robust
    const sorted = [...filtered].sort((a, b) => {
      const pctA = Number(a.progressPercentage || 0);
      const pctB = Number(b.progressPercentage || 0);
      if (pctB !== pctA) return pctB - pctA;
      return a.name.localeCompare(b.name);
    });
    
    setFilteredModules(sorted);
  };
  
  // SYNC
  const handleSync = async () => {
    try {
      setSyncing(true);
      await planeService.syncData();
      toast.success('Sincronización iniciada');
      setTimeout(fetchModules, 2000);
    } catch (error) {
      console.error('Error syncing:', error);
      toast.error('Error al sincronizar');
    } finally {
      setSyncing(false);
    }
  };
  
  // EFFECTS
  useEffect(() => {
    fetchModules();
  }, []);
  
  useEffect(() => {
    applyFilters(modules, filterStatus, searchQuery);
  }, [filterStatus, searchQuery, modules]);

  // Real-time sync for tasks view
  useEffect(() => {
    if (viewMode === 'tasks') {
      fetchTasksByModule();
      const interval = setInterval(fetchTasksByModule, 5000);
      return () => clearInterval(interval);
    }
  }, [viewMode, taskFilters]);
  
  // SELECT MODULE
  const handleSelectModule = (module: PlaneModule) => {
    setSelectedModule(module);
    setViewMode('kanban');
  };

  const handleBackToGrid = () => {
    setViewMode('grid');
    setSelectedModule(null);
  };
  
  // RENDER
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 sm:px-8 py-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            {/* Back Button - Show when NOT in grid view */}
            {viewMode !== 'grid' && (
              <motion.button
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleBackToGrid}
                className="flex items-center justify-center w-10 h-10 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-all font-semibold"
                title="Volver a vista de grid"
              >
                <ArrowLeft size={20} />
              </motion.button>
            )}
            <div>
              <h1 className="text-3xl sm:text-4xl font-black text-slate-900">
                {viewMode === 'grid' ? 'Módulos de Gestión' : selectedModule?.name || 'Módulos de Gestión'}
              </h1>
              <p className="text-slate-600 mt-2">
                {viewMode === 'grid' 
                  ? 'Gestiona y monitorea los módulos de negocio del proyecto'
                  : `${viewMode === 'kanban' ? 'Vista Kanban' : 'Vista de Tareas'} - ${selectedModule?.name}`
                }
              </p>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-opacity-90 disabled:opacity-50 transition-all font-semibold"
          >
            <RefreshCw size={18} className={syncing ? 'animate-spin' : ''} />
            <span>{syncing ? 'Sincronizando...' : 'Sincronizar'}</span>
          </motion.button>
        </div>
        
        {/* Tabs: Grid vs Kanban vs Tasks */}
        <div className="flex space-x-2 mb-6 flex-wrap gap-2">
          <button
            onClick={() => { setViewMode('grid'); setSelectedModule(null); }}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-semibold transition-all ${
              viewMode === 'grid'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Grid3x3 size={18} />
            <span>Vista de Grid</span>
          </button>
          <button
            onClick={() => setViewMode('tasks')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-semibold transition-all ${
              viewMode === 'tasks'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <LayoutGrid size={18} />
            <span>Tareas por Módulo</span>
          </button>
          <button
            onClick={() => setViewMode('kanban')}
            disabled={!selectedModule}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              viewMode === 'kanban'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <LayoutGrid size={18} />
            <span>
              {selectedModule ? `Kanban - ${selectedModule.name}` : 'Vista Kanban'}
            </span>
          </button>
        </div>

        {/* GRID VIEW CONTROLS */}
        <AnimatePresence>
          {viewMode === 'grid' && (
            <motion.div
              key="grid-controls"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {/* Search */}
              <div className="relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar módulos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all"
                />
              </div>
              
              {/* Filter Dropdown */}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
                className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all cursor-pointer font-semibold"
              >
                <option value="all">Todos los módulos</option>
                <option value="completed">Certificados (100%)</option>
                <option value="in_progress">En Progreso (0%-100%)</option>
                <option value="pending">Pendientes (0%)</option>
              </select>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* MAIN CONTENT */}
      <div className="p-6 sm:p-8">
        <AnimatePresence mode="wait">
          {/* GRID VIEW */}
          {viewMode === 'grid' && (
            <motion.div
              key="grid-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {loading ? (
                <div className="flex justify-center items-center h-64">
                  <Loader2 size={32} className="animate-spin text-blue-600" />
                </div>
              ) : filteredModules.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 bg-white rounded-2xl border-2 border-dashed border-slate-200">
                  <AlertCircle size={48} className="text-slate-300 mb-4" />
                  <p className="text-slate-500 font-semibold">
                    {modules.length === 0 ? 'No se encontraron módulos' : 'No coincide con la búsqueda'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Stats Bar */}
                  <div className="mb-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                      <p className="text-xs font-bold text-slate-600 uppercase">Total</p>
                      <p className="text-2xl font-black text-blue-600 mt-1">
                        {modules.length}
                      </p>
                    </div>
                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                      <p className="text-xs font-bold text-slate-600 uppercase">Certificados</p>
                      <p className="text-2xl font-black text-green-600 mt-1">
                        {modules.filter(m => m.progressPercentage === 100).length}
                      </p>
                    </div>
                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                      <p className="text-xs font-bold text-slate-600 uppercase">En Progreso</p>
                      <p className="text-2xl font-black text-blue-600 mt-1">
                        {modules.filter(m => m.progressPercentage > 0 && m.progressPercentage < 100).length}
                      </p>
                    </div>
                    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                      <p className="text-xs font-bold text-slate-600 uppercase">Promedio</p>
                      <p className="text-2xl font-black text-amber-600 mt-1">
                        {modules.length > 0
                          ? Math.round(modules.reduce((sum, m) => sum + m.progressPercentage, 0) / modules.length)
                          : 0}%
                      </p>
                    </div>
                  </div>
                  
                  {/* Results Info */}
                  <div className="mb-6 flex items-center space-x-2 text-sm font-bold text-slate-600">
                    <TrendingUp size={16} className="text-medellin-blue" />
                    <span>
                      Mostrando {filteredModules.length} de {modules.length} módulos
                    </span>
                  </div>
                  
                  {/* Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredModules.map((module, index) => (
                      <motion.div
                        key={module.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.05 }}
                      >
                        <ModuleCard
                          module={module}
                          onClick={() => handleSelectModule(module)}
                          isSelected={selectedModule?.id === module.id}
                          index={index}
                        />
                      </motion.div>
                    ))}
                  </div>
                </>
              )}
            </motion.div>
          )}
          
          {/* TASKS VIEW */}
          {viewMode === 'tasks' && (
            <motion.div
              key="tasks-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <TasksFilterBar
                onFilterChange={(newFilters: any) => setTaskFilters(newFilters)}
                onClear={() => setTaskFilters({ moduleId: '', priority: '', cycleId: '', label: '' } as any)}
              />
              
              <div className="mt-6">
                {loading ? (
                  <div className="flex justify-center items-center h-64">
                    <Loader2 size={32} className="animate-spin text-blue-600" />
                  </div>
                ) : (
                  <ModuleAccordion
                    modules={tasksByModule}
                    loading={loading}
                    onRefresh={fetchTasksByModule}
                  />
                )}
              </div>
            </motion.div>
          )}
          
          {/* KANBAN VIEW */}
          {viewMode === 'kanban' && selectedModule && (
            <motion.div
              key="kanban-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <ModuleKanban 
                module={selectedModule}
                onBack={handleBackToGrid}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ModulesPage;

