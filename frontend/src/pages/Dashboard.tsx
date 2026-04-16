import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planeService, PlaneStats, RecentIssue } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatsGrid from '../components/dashboard/StatsGrid';
import ActivityTable from '../components/dashboard/ActivityTable';
import ModuleProgress from '../components/dashboard/ModuleProgress';
import DistributionChart from '../components/dashboard/DistributionChart';

const DashboardPage: React.FC = () => {
    const [stats, setStats] = useState<PlaneStats | null>(null);
    const [recentIssues, setRecentIssues] = useState<RecentIssue[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [fetchingAudit, setFetchingAudit] = useState(false);
    const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
    const [hasUpdates, setHasUpdates] = useState(false);

    const fetchData = useCallback(async (isInitial = false) => {
        try {
            if (isInitial) setLoading(true);
            
            // Execute non-blocking parallel fetch
            planeService.getStats().then(s => {
                setStats(s);
                // Si es la carga inicial, quitamos el loading screen tan pronto las cajas de estadísticas carguen.
                if (isInitial) setLoading(false);
            }).catch(e => console.error("Stats Error", e));

            planeService.getRecentIssues().then(i => {
                setRecentIssues(i);
            }).catch(e => console.error("Issues Error", e));

            setLastUpdate(new Date());
            setHasUpdates(false);
        } catch (e) {
            console.error("Dashboard Load Error", e);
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
            toast.success('Cambios de Plane sincronizados automáticamente', { icon: '⚡' });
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

    const handleShowFullAudit = async () => {
        setFetchingAudit(true);
        try {
            const moreIssues = await planeService.getRecentIssues(100);
            setRecentIssues(moreIssues);
        } catch (e) {
            toast.error("Error al cargar la auditoría completa.");
        } finally {
            setFetchingAudit(false);
        }
    };

    return (
        <DashboardLayout>
            <div className="space-y-8">
                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-white">Centro de Gestión de Proyectos</h1>
                        <p className="text-white/60 mt-1">Sincronizado en tiempo real con Plane API</p>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="text-right hidden sm:block">
                            <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center justify-end">
                                <Clock size={12} className="mr-1.5" />
                                {hasUpdates ? '¡Nuevos cambios disponibles!' : `Última Actualización: ${lastUpdate.toLocaleTimeString()}`}
                            </p>
                        </div>
                        <div className="relative">
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={handleSync}
                                disabled={syncing}
                                className={`flex items-center space-x-2 px-6 py-2.5 rounded-xl disabled:opacity-50 transition-all font-semibold shadow-lg ${
                                    hasUpdates 
                                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/20' 
                                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
                                }`}
                            >
                                <RefreshCw size={18} className={syncing ? 'animate-spin' : ''} />
                                <span>{syncing ? 'Sincronizando...' : hasUpdates ? 'Actualizar ahora' : 'Sincronizar'}</span>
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

                {/* Main KPIs */}
                <StatsGrid stats={stats} loading={loading} />

                {/* Secondary Section */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-3">
                        <DistributionChart
                            title="Distribución de Estados"
                            data={stats?.stateDistribution || {}}
                            loading={loading}
                        />
                    </div>
                    <div className="lg:col-span-9">
                        <ActivityTable
                            items={recentIssues.map(i => ({
                                id: i.id,
                                displayId: i.displayId,
                                name: i.name,
                                status: i.status || (i as any).state,
                                statusGroup: i.statusGroup || 'backlog',
                                priority: i.priority,
                                modules: i.modules,
                                updatedAt: i.updatedAt
                            }))}
                            loading={loading}
                            onShowFullAudit={handleShowFullAudit}
                            isLoadingFull={fetchingAudit}
                        />
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
};

export default DashboardPage;
