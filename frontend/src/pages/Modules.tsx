import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, RefreshCw, Grid3x3, LayoutGrid } from 'lucide-react';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planeService, PlaneModule, ModuleWithTasks } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import ModuleCard from '../components/dashboard/ModuleCard';
import ModuleKanban from '../components/dashboard/ModuleKanban';
import ModuleAccordion from '../components/dashboard/ModuleAccordion';

const ModulesPage: React.FC = () => {
    const location = useLocation();
    const [modules, setModules] = useState<PlaneModule[]>([]);
    const [tasksByModule, setTasksByModule] = useState<ModuleWithTasks[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [viewMode, setViewMode] = useState<'grid' | 'kanban' | 'tasks'>('grid');
    const [selectedModule, setSelectedModule] = useState<PlaneModule | null>(null);
    const [hasUpdates, setHasUpdates] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState(Date.now());

    // Reset view when location changes (e.g. clicking sidebar while already in a submodule)
    useEffect(() => {
        if (location.pathname === '/modules') {
            setViewMode('grid');
            setSelectedModule(null);
        }
    }, [location.pathname]);

    const fetchData = useCallback(async (isInitial = false) => {
        try {
            if (isInitial) setLoading(true);
            const [m, t] = await Promise.all([
                planeService.getModules(),
                planeService.getTasksByModule()
            ]);
            setModules(m);
            setTasksByModule(t);
            setHasUpdates(false);
            setLastSyncTime(Date.now());
        } catch (e) {
            console.error("Modules Load Error", e);
        } finally {
            if (isInitial) setLoading(false);
        }
    }, []);

    const handleSync = async () => {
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
    }, [fetchData]);

    useEffect(() => {
        fetchData(true);
    }, [fetchData]);

    useAutoRefresh({
        enabled: !loading,
        localRefreshMs: 90000,
        planeCheckMs: 60000,
        onLocalRefresh: () => fetchData(false),
        onAutoSync: handleAutoSync,
        checkUpdates: planeService.checkUpdates,
        onPlaneChangesDetected: () => setHasUpdates(true)
    });

    return (
        <DashboardLayout>
            <div className="space-y-8">
                {/* Advanced Header Section - Mobile Optimized */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/5 relative z-20">
                    <div className="space-y-1 lg:space-y-2">
                        <div className="flex items-center space-x-3">
                            <div className="w-1.5 lg:w-2 h-6 lg:h-8 bg-medellin-blue rounded-full shadow-[0_0_15px_rgba(59,130,246,0.5)]" />
                            <h1 className="text-2xl lg:text-4xl font-black text-white tracking-tighter uppercase italic leading-tight">
                                Módulos <span className="text-medellin-blue">de Gestión</span>
                            </h1>
                        </div>
                        <p className="text-white/40 text-[9px] lg:text-xs font-bold uppercase tracking-[0.15em] ml-5 lg:ml-6">
                            Arquitectura legal y eficiencia operativa
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 lg:gap-4 bg-black/40 lg:bg-black/20 p-2 lg:p-1.5 rounded-2xl lg:rounded-[1.25rem] border border-white/10 backdrop-blur-xl shadow-2xl">
                        <div className="flex p-1 bg-white/5 rounded-xl border border-white/5">
                            <button
                                onClick={() => setViewMode('grid')}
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
                                onClick={() => setViewMode('tasks')}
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

                {/* Content - Robust Navigation with Dynamic Keys */}
                <div className="min-h-[60vh] relative">
                    <AnimatePresence mode="wait" initial={false}>
                        {loading ? (
                            <motion.div 
                                key="loading-state"
                                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                                className="flex flex-col justify-center items-center h-64"
                            >
                                <Loader2 size={32} className="animate-spin text-medellin-blue mb-4" />
                                <p className="text-white/20 text-[10px] font-black uppercase tracking-widest">Iniciando arquitectura...</p>
                            </motion.div>
                        ) : viewMode === 'grid' ? (
                            <motion.div
                                key={`grid-view-${modules.length}`}
                                initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.02 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 lg:gap-8"
                            >
                                {modules.length > 0 ? (
                                    modules.map((m, idx) => (
                                        <ModuleCard 
                                            key={`${m.id}-${idx}`} 
                                            module={m} 
                                            index={idx} 
                                            onClick={() => { setSelectedModule(m); setViewMode('kanban'); }} 
                                        />
                                    ))
                                ) : (
                                    <div className="col-span-full flex flex-col items-center justify-center h-64 bg-white/5 rounded-3xl border border-white/10">
                                        <RefreshCw size={32} className="text-white/10 mb-4" />
                                        <p className="text-white/40 font-bold uppercase tracking-widest text-xs">No se encontraron módulos activos</p>
                                    </div>
                                )}
                            </motion.div>
                        ) : viewMode === 'tasks' ? (
                            <motion.div
                                key="tasks-view"
                                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                            >
                                <ModuleAccordion modules={tasksByModule} loading={loading} onRefresh={() => fetchData(false)} />
                            </motion.div>
                        ) : viewMode === 'kanban' && selectedModule && (
                            <motion.div
                                key={`kanban-view-${selectedModule.id}`}
                                initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            >
                                <ModuleKanban 
                                    module={selectedModule} 
                                    initialTasks={tasksByModule.find(m => m.id === selectedModule.id)?.tasks || []}
                                    onBack={() => { setViewMode('grid'); setSelectedModule(null); }} 
                                    refreshTrigger={lastSyncTime} 
                                />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </DashboardLayout>
    );
};

export default ModulesPage;
