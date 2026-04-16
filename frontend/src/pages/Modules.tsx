import React, { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, RefreshCw, Grid3x3, LayoutGrid } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planeService, PlaneModule, ModuleWithTasks } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import ModuleCard from '../components/dashboard/ModuleCard';
import ModuleKanban from '../components/dashboard/ModuleKanban';
import ModuleAccordion from '../components/dashboard/ModuleAccordion';

const ModulesPage: React.FC = () => {
    const [modules, setModules] = useState<PlaneModule[]>([]);
    const [tasksByModule, setTasksByModule] = useState<ModuleWithTasks[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [viewMode, setViewMode] = useState<'grid' | 'kanban' | 'tasks'>('grid');
    const [selectedModule, setSelectedModule] = useState<PlaneModule | null>(null);
    const [hasUpdates, setHasUpdates] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState(Date.now());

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
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <h1 className="text-3xl font-bold text-white">Módulos de Gestión</h1>
                        <p className="text-white/60 mt-1">Estructura legal y progreso de negocio</p>
                    </div>

                    <div className="flex items-center gap-3 bg-white/5 p-1 rounded-xl border border-white/10 backdrop-blur-sm">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`flex items-center space-x-2 px-6 py-2.5 rounded-lg font-semibold transition-all ${
                                viewMode === 'grid' ? 'bg-premium-blue text-white shadow-lg' : 'text-white/60 hover:text-white'
                            }`}
                        >
                            <Grid3x3 size={18} />
                            <span>Grid</span>
                        </button>
                        <button
                            onClick={() => setViewMode('tasks')}
                            className={`flex items-center space-x-2 px-6 py-2.5 rounded-lg font-semibold transition-all ${
                                viewMode === 'tasks' ? 'bg-premium-blue text-white shadow-lg' : 'text-white/60 hover:text-white'
                            }`}
                        >
                            <LayoutGrid size={18} />
                            <span>Tareas</span>
                        </button>
                        
                        <div className="relative ml-2">
                            <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={handleSync}
                                disabled={syncing}
                                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl disabled:opacity-50 transition-all font-semibold shadow-lg ${
                                    hasUpdates 
                                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/20' 
                                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
                                }`}
                                title="Sincronizar con Plane"
                            >
                                <RefreshCw size={18} className={syncing ? 'animate-spin' : ''} />
                                <span className="hidden sm:inline">{syncing ? 'Sync...' : hasUpdates ? 'Actualizar' : 'Sincronizar'}</span>
                                {hasUpdates && !syncing && (
                                    <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-3 w-3 bg-orange-500 border border-white"></span>
                                    </span>
                                )}
                            </motion.button>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="min-h-[500px]">
                    <AnimatePresence mode="wait">
                        {loading ? (
                            <motion.div 
                                key="loading"
                                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                                className="flex justify-center items-center h-64"
                            >
                                <Loader2 size={32} className="animate-spin text-premium-blue" />
                            </motion.div>
                        ) : viewMode === 'grid' ? (
                            <motion.div
                                key="grid"
                                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                            >
                                {modules.map((m, idx) => (
                                    <ModuleCard key={m.id} module={m} index={idx} onClick={() => { setSelectedModule(m); setViewMode('kanban'); }} />
                                ))}
                            </motion.div>
                        ) : viewMode === 'tasks' ? (
                            <motion.div
                                key="tasks"
                                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                            >
                                <ModuleAccordion modules={tasksByModule} loading={loading} onRefresh={() => fetchData(false)} />
                            </motion.div>
                        ) : viewMode === 'kanban' && selectedModule && (
                            <motion.div
                                key="kanban"
                                initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                            >
                                <ModuleKanban module={selectedModule} onBack={() => { setViewMode('grid'); setSelectedModule(null); }} refreshTrigger={lastSyncTime} />
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </DashboardLayout>
    );
};

export default ModulesPage;
