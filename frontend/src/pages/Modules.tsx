import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, RefreshCw, Grid3x3, LayoutGrid, Tag } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planeService, PlaneModule, ModuleWithTasks } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import ModuleCard from '../components/dashboard/ModuleCard';
import ModuleKanban from '../components/dashboard/ModuleKanban';
import ModuleAccordion from '../components/dashboard/ModuleAccordion';
import FilteredTaskCard from '../components/dashboard/FilteredTaskCard';
import TagFilter from '../components/dashboard/TagFilter';
import LabelAchievements from '../components/dashboard/LabelAchievements';
import { LabelItem } from '../api/plane';

// Global cache to persist data across component remounts (avoids blue loading screen)
let modulesCache: PlaneModule[] | null = null;
let tasksCache: ModuleWithTasks[] | null = null;

const ModulesPage: React.FC = () => {
    const location = useLocation();
    const [modules, setModules] = useState<PlaneModule[]>(modulesCache || []);
    const [tasksByModule, setTasksByModule] = useState<ModuleWithTasks[]>(tasksCache || []);
    const [loading, setLoading] = useState(!modulesCache);
    const [syncing, setSyncing] = useState(false);
    const [viewMode, setViewMode] = useState<'grid' | 'kanban' | 'tasks'>('grid');
    const [selectedModule, setSelectedModule] = useState<PlaneModule | null>(null);
    const [hasUpdates, setHasUpdates] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState(Date.now());
    const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
    const [availableLabels, setAvailableLabels] = useState<LabelItem[]>([]);

    // Security Guards for Navigation
    const [isNavigating, setIsNavigating] = useState(false);
    const navTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

    // Fail-safe: Si la navegación se queda bloqueada por más de 1.5s, resetearla
    useEffect(() => {
        if (isNavigating) {
            const timer = setTimeout(() => {
                setIsNavigating(false);
                console.warn("⚠️ [NAV] Navigation fail-safe triggered");
            }, 1500);
            return () => clearTimeout(timer);
        }
    }, [isNavigating]);

    // Reset view and SCROLL when location changes (including sidebar clicks)
    useEffect(() => {
        if (location.pathname === '/modules') {
            console.log("🚀 [NAV] Route detected: Resetting to Grid");
            setViewMode('grid');
            setSelectedModule(null);
            setIsNavigating(false);
            
            // Force scroll to top aggressively
            const mainContainer = document.querySelector('.overflow-y-auto');
            if (mainContainer) {
                mainContainer.scrollTo({ top: 0, behavior: 'auto' });
            }
        }
    }, [location.pathname]);

    const fetchData = useCallback(async (isInitial = false) => {
        try {
            if (isInitial && !modulesCache) setLoading(true);
            const [m, t] = await Promise.all([
                planeService.getModules(),
                planeService.getTasksByModule()
            ]);
            
            // Update local state
            setModules(m);
            setTasksByModule(t);
            
            // Extract unique labels for filtering
            const labelsMap = new Map<string, LabelItem>();
            t.forEach(mod => {
                mod.tasks.forEach(task => {
                    task.labels.forEach(label => {
                        labelsMap.set(label.name, label);
                    });
                });
            });
            setAvailableLabels(Array.from(labelsMap.values()));
            
            // Update global cache
            modulesCache = m;
            tasksCache = t;

            setHasUpdates(false);
            setLastSyncTime(Date.now());
        } catch (e) {
            console.error("🚀 [MODULES] Load Error", e);
        } finally {
            setLoading(false);
        }
    }, []);

    const handleSync = async () => {
        if (isNavigating) return;
        setSyncing(true);
        setHasUpdates(false);
        try {
            await planeService.syncData();
            await fetchData(false);
            toast.success('Sincronización Exitosa');
        } catch (e) {
            toast.error('Error al sincronizar');
        } finally {
            setSyncing(false);
        }
    };

    const handleAutoSync = useCallback(async () => {
        if (isNavigating || viewMode === 'kanban') return; // Don't auto-sync while navigating or in Kanban
        setSyncing(true);
        try {
            await planeService.syncData();
            await fetchData(false);
            toast.success('Módulos actualizados automáticamente', { icon: '⚡' });
        } catch (e) {
            console.error("Auto-sync error", e);
        } finally {
            setSyncing(false);
        }
    }, [fetchData, isNavigating, viewMode]);

    // Unified Navigation Manager
    const safeNavigate = useCallback((mode: 'grid' | 'kanban' | 'tasks', module: PlaneModule | null = null) => {
        if (isNavigating) return;

        setIsNavigating(true);
        
        // Force scroll to top of the main layout container
        const mainContainer = document.querySelector('.overflow-y-auto');
        if (mainContainer) mainContainer.scrollTo({ top: 0, behavior: 'auto' });

        if (mode === 'kanban' && module) {
            setSelectedModule(module);
            setSelectedLabel(null); // Clear filter when entering Kanban
            setViewMode('kanban');
            setTimeout(() => setIsNavigating(false), 400);
        } else if (mode === 'grid') {
            setViewMode('grid');
            setSelectedLabel(null);
            // We keep the selectedModule for a bit to allow exit animation to use its ID for the key if needed
            // But since we removed 'wait', we can be faster
            setTimeout(() => {
                setSelectedModule(null);
                setIsNavigating(false);
            }, 300);
        } else if (mode === 'tasks') {
            setViewMode('tasks');
            setSelectedModule(null);
            setTimeout(() => setIsNavigating(false), 400);
        }
    }, [isNavigating]);

    const handleModuleClick = (m: PlaneModule) => safeNavigate('kanban', m);
    const handleBackToGrid = () => safeNavigate('grid');

    useEffect(() => {
        fetchData(true);
        return () => {
            if (navTimeoutRef.current) clearTimeout(navTimeoutRef.current);
        };
    }, [fetchData]);

    useAutoRefresh({
        enabled: !loading && !syncing && !isNavigating,
        localRefreshMs: 20000, // Very fast local refresh
        planeCheckMs: 8000,    // Extreme plane checking (8s)
        onLocalRefresh: () => fetchData(false),
        onAutoSync: handleAutoSync,
        checkUpdates: planeService.checkUpdates,
        onPlaneChangesDetected: () => setHasUpdates(true)
    });

    return (
        <DashboardLayout>
            <div className="space-y-8">
                {/* Advanced Header Section */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/5 relative z-20">
                    <div className="space-y-1 lg:space-y-2">
                        <div className="flex items-center space-x-3">
                            <div className="w-1.5 lg:w-2 h-6 lg:h-8 bg-medellin-blue rounded-full shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                            <h1 className="text-2xl lg:text-4xl font-black text-white tracking-tighter uppercase italic leading-tight">
                                Módulos de Gestión
                            </h1>
                        </div>
                        <p className="text-white/40 text-[9px] lg:text-xs font-bold uppercase tracking-[0.15em] ml-5 lg:ml-6">
                            Arquitectura legal y eficiencia operativa
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 lg:gap-4 bg-black/40 lg:bg-black/20 p-2 lg:p-1.5 rounded-2xl lg:rounded-[1.25rem] border border-white/10 backdrop-blur-xl shadow-2xl">
                        <div className="flex p-1 bg-white/5 rounded-xl border border-white/5">
                            <button
                                onClick={() => safeNavigate('grid')}
                                className={`flex-1 sm:flex-none flex items-center justify-center space-x-2 px-4 lg:px-6 py-2 rounded-lg font-black text-[9px] lg:text-[11px] uppercase tracking-widest transition-all duration-300 ${
                                    viewMode === 'grid' 
                                    ? 'bg-medellin-blue text-white shadow-lg shadow-blue-500/20' 
                                    : 'text-white/40 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <Grid3x3 size={14} strokeWidth={3} />
                                <span>Grid</span>
                            </button>
                            <button
                                onClick={() => safeNavigate('tasks')}
                                className={`flex-1 sm:flex-none flex items-center justify-center space-x-2 px-4 lg:px-6 py-2 rounded-lg font-black text-[9px] lg:text-[11px] uppercase tracking-widest transition-all duration-300 ${
                                    viewMode === 'tasks' 
                                    ? 'bg-medellin-blue text-white shadow-lg shadow-blue-500/20' 
                                    : 'text-white/40 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <LayoutGrid size={14} strokeWidth={3} />
                                <span>Tareas</span>
                            </button>
                        </div>
                        
                        <div className="h-8 w-[1px] bg-white/10 mx-1" />

                        <div className="relative">
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={handleSync}
                                disabled={syncing}
                                className={`w-full sm:w-auto flex items-center justify-center gap-3 px-6 lg:px-8 py-3 rounded-xl disabled:opacity-50 transition-all font-black text-[9px] lg:text-[11px] uppercase tracking-[0.15em] shadow-2xl ${
                                    hasUpdates 
                                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/40' 
                                    : 'bg-white text-slate-900 border border-white/20'
                                }`}
                            >
                                <RefreshCw size={14} strokeWidth={3} className={syncing ? 'animate-spin' : ''} />
                                <span>{syncing ? 'Procesando...' : hasUpdates ? 'Nuevos Cambios' : 'Sincronizar'}</span>
                                {hasUpdates && !syncing && (
                                    <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400/40 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-gradient-to-tr from-orange-600 to-amber-400 border-2 border-white shadow-sm"></span>
                                    </span>
                                )}
                            </motion.button>
                        </div>
                    </div>
                </div>

                {/* Logros por etiqueta + Filtro — solo en vista grid */}
                {!loading && viewMode === 'grid' && (
                    <div className="space-y-4">
                        <LabelAchievements
                            availableLabels={availableLabels}
                            selectedLabel={selectedLabel}
                            onSelectLabel={setSelectedLabel}
                        />
                        <TagFilter
                            availableLabels={availableLabels}
                            selectedLabel={selectedLabel}
                            onSelectLabel={setSelectedLabel}
                        />
                    </div>
                )}

                {/* Content - Deterministic Navigation with Persistent Cache */}
                <div className="min-h-[60vh] relative">
                {/* Content - Static Rendering for Stability */}
                <div className="min-h-[60vh] relative">
                    {loading && modules.length === 0 ? (
                        <div className="flex flex-col justify-center items-center h-64">
                            <Loader2 size={32} className="animate-spin text-medellin-blue mb-4" />
                            <p className="text-white/20 text-[10px] font-black uppercase tracking-widest">Sincronizando Sistema Medellín...</p>
                        </div>
                    ) : selectedLabel ? (
                        <motion.div
                            key={`filtered-${selectedLabel}`}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-6 relative z-10"
                        >
                            {/* Logro detallado de la etiqueta seleccionada */}
                            <LabelAchievements
                                availableLabels={availableLabels}
                                selectedLabel={selectedLabel}
                                onSelectLabel={setSelectedLabel}
                            />
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 lg:gap-8">
                                {tasksByModule.flatMap(mod =>
                                    mod.tasks
                                        .filter(task => task.labels.some(l => l.name === selectedLabel))
                                        .map(task => ({ ...task, moduleName: mod.name }))
                                ).map((taskWithMod, idx) => (
                                    <FilteredTaskCard
                                        key={taskWithMod.id}
                                        task={taskWithMod}
                                        moduleName={taskWithMod.moduleName}
                                        index={idx}
                                    />
                                ))}
                            </div>
                        </motion.div>
                    ) : viewMode === 'grid' ? (
                        <motion.div
                            key="main-module-grid"
                            initial={{ opacity: 0 }} 
                            animate={{ opacity: 1 }} 
                            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 lg:gap-8 relative z-10"
                        >
                            {modules.map((m, idx) => (
                                <ModuleCard 
                                    key={m.id} 
                                    module={m} 
                                    index={idx} 
                                    onClick={() => handleModuleClick(m)} 
                                />
                            ))}
                        </motion.div>
                    ) : viewMode === 'kanban' && selectedModule ? (
                        <motion.div
                            key={`kanban-${selectedModule.id}`}
                            initial={{ opacity: 0, x: 20 }} 
                            animate={{ opacity: 1, x: 0 }}
                            className="relative z-10"
                        >
                            <ModuleKanban 
                                module={selectedModule} 
                                initialTasks={tasksByModule.find(m => m.id === selectedModule.id)?.tasks || []}
                                onBack={handleBackToGrid} 
                                refreshTrigger={lastSyncTime} 
                            />
                        </motion.div>
                    ) : viewMode === 'tasks' ? (
                        <motion.div
                            key="global-tasks"
                            initial={{ opacity: 0, y: 20 }} 
                            animate={{ opacity: 1, y: 0 }}
                            className="relative z-10"
                        >
                            <div className="glass-panel p-6">
                                <ModuleAccordion modules={tasksByModule} />
                            </div>
                        </motion.div>
                    ) : null}
                </div>
                </div>
            </div>
        </DashboardLayout>
    );
};

export default ModulesPage;
