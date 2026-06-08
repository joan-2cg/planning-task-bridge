import React, { useEffect, useState, useCallback, Component } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Clock, Trophy, ChevronRight, Target, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { planeService, PlaneStats, RecentIssue } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatsGrid from '../components/dashboard/StatsGrid';
import ActivityTable from '../components/dashboard/ActivityTable';
import DistributionChart from '../components/dashboard/DistributionChart';

class ErrorBoundary extends Component<{children: React.ReactNode}, {hasError: boolean}> {
  constructor(props: any) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

// Global cache for Dashboard to ensure immediate UI feedback
let dashboardStatsCache: PlaneStats | null = null;
let dashboardIssuesCache: RecentIssue[] = [];

const DashboardPage: React.FC = () => {
    const navigate = useNavigate();
    const [stats, setStats] = useState<PlaneStats | null>(dashboardStatsCache);
    const [recentIssues, setRecentIssues] = useState<RecentIssue[]>(dashboardIssuesCache);
    const [loading, setLoading] = useState(!dashboardStatsCache);
    const [syncing, setSyncing] = useState(false);
    const [fetchingAudit, setFetchingAudit] = useState(false);
    const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
    const [hasUpdates, setHasUpdates] = useState(false);

    const fetchData = useCallback(async (isInitial = false) => {
        try {
            if (isInitial && !dashboardStatsCache) setLoading(true);
            
            const results = await Promise.allSettled([
                planeService.getStats(),
                planeService.getRecentIssues()
            ]);

            let hasErrors = false;

            if (results[0].status === 'fulfilled') {
                const s = results[0].value;
                setStats(s);
                dashboardStatsCache = s;
            } else {
                console.error("Stats Error", results[0].reason);
                hasErrors = true;
            }

            if (results[1].status === 'fulfilled') {
                const i = results[1].value;
                setRecentIssues(i);
                dashboardIssuesCache = i;
            } else {
                console.error("Issues Error", results[1].reason);
                hasErrors = true;
            }

            if (hasErrors && !dashboardStatsCache && isInitial) {
                toast.error("Error al obtener datos del servidor. Reintentando en segundo plano...");
            }
            
            setLastUpdate(new Date());
            setHasUpdates(false);
        } catch (e) {
            console.error("Dashboard Load Error", e);
        } finally {
            setLoading(false);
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
                        <h1 className="text-3xl font-bold text-white tracking-tight">Monitor Operativo</h1>
                        <p className="text-white/40 text-sm mt-1 uppercase tracking-widest font-bold">Estado Real-Time del Proyecto</p>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="text-right hidden sm:block">
                            <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center justify-end">
                                <Clock size={12} className="mr-1.5 opacity-50" />
                                {hasUpdates ? '¡Nuevos cambios disponibles!' : `Actualizado: ${lastUpdate.toLocaleTimeString()}`}
                            </p>
                        </div>
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={handleSync}
                            disabled={syncing}
                            className={`flex items-center space-x-2 px-6 py-2.5 rounded-xl disabled:opacity-50 transition-all font-semibold shadow-lg ${
                                hasUpdates 
                                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-500/20' 
                                : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'
                            }`}
                        >
                            <RefreshCw size={18} className={syncing ? 'animate-spin' : ''} />
                            <span>{syncing ? 'Sincronizando...' : hasUpdates ? 'Actualizar ahora' : 'Sincronizar'}</span>
                        </motion.button>
                    </div>
                </div>

                {/* Main KPIs */}
                <StatsGrid stats={stats} loading={loading} />

                {/* Sección Secundaria */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    <div className="lg:col-span-4 h-full">
                        <DistributionChart
                            title="Distribución Operativa"
                            data={stats?.stateDistribution || {}}
                            loading={loading}
                        />
                    </div>
                    <div className="lg:col-span-8 h-full">
                        <ActivityTable
                            items={(recentIssues || []).map(i => ({
                                id: i.id,
                                displayId: i.displayId,
                                name: i.name,
                                status: i.status || (i as any).state,
                                statusGroup: i.statusGroup || 'backlog',
                                priority: i.priority,
                                labels: i.labels || [],
                                modules: i.modules || [],
                                updatedAt: i.updatedAt
                            }))}
                            loading={loading}
                            onShowFullAudit={handleShowFullAudit}
                            isLoadingFull={fetchingAudit}
                        />
                    </div>
                </div>

                {/* Logros — preview card */}
                <motion.button
                    onClick={() => navigate('/achievements')}
                    whileHover={{ scale: 1.005 }}
                    whileTap={{ scale: 0.998 }}
                    className="w-full text-left glass-panel rounded-2xl border border-white/10 hover:border-premium-blue/30 p-6 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="p-3 bg-amber-500/15 rounded-xl border border-amber-500/20 group-hover:bg-amber-500/20 transition-colors">
                                <Trophy size={22} className="text-amber-400" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-white/30 uppercase tracking-widest mb-0.5">Módulo de Inteligencia</p>
                                <h3 className="text-lg font-black text-white">Logros del Proyecto</h3>
                                <p className="text-xs text-white/40 mt-0.5">Análisis IA por ciclo — corto, mediano y largo plazo</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-6">
                            <div className="hidden md:flex items-center gap-6">
                                <div className="flex items-center gap-2 text-emerald-400">
                                    <Target size={14} />
                                    <span className="text-[10px] font-black uppercase tracking-wider">Ciclo actual</span>
                                </div>
                                <div className="flex items-center gap-2 text-indigo-400">
                                    <TrendingUp size={14} />
                                    <span className="text-[10px] font-black uppercase tracking-wider">Proyección</span>
                                </div>
                            </div>
                            <ChevronRight size={18} className="text-white/20 group-hover:text-premium-blue group-hover:translate-x-1 transition-all" />
                        </div>
                    </div>
                </motion.button>
            </div>
        </DashboardLayout>
    );
};

export default DashboardPage;
