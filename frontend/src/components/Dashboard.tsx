import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LogOut, Bell, LayoutDashboard, Settings, 
  Search, Menu, Clock, ShieldCheck, Layout as LayoutIcon,
  RefreshCw, Zap, CheckCircle2, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';

import { useAuth } from '../hooks/useAuth';
import { useAutoRefresh, RefreshMode } from '../hooks/useAutoRefresh';
import Logo from './Logo';
import { planeService, PlaneStats, RecentIssue } from '../api/plane';

// Componentes
import DashboardHeader from './dashboard/DashboardHeader';
import StatsGrid from './dashboard/StatsGrid';
import ActivityTable from './dashboard/ActivityTable';
import DistributionChart from './dashboard/DistributionChart';
import ModuleProgress from './dashboard/ModuleProgress';

// ── Indicador LIVE ────────────────────────────────────────────────────────────
const LiveIndicator: React.FC<{ mode: RefreshMode; lastUpdate: Date }> = ({ mode, lastUpdate }) => {
  const configs: Record<RefreshMode, { color: string; pulse: boolean; label: string; icon: React.ReactNode }> = {
    idle: {
      color: 'bg-emerald-500',
      pulse: false,
      label: `Actualizado ${lastUpdate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Bogota' })}`,
      icon: <CheckCircle2 size={11} />,
    },
    'local-refreshing': {
      color: 'bg-blue-400',
      pulse: true,
      label: 'Actualizando vista…',
      icon: <RefreshCw size={11} className="animate-spin" />,
    },
    syncing: {
      color: 'bg-amber-400',
      pulse: true,
      label: 'Sincronizando con Plane…',
      icon: <Zap size={11} />,
    },
    error: {
      color: 'bg-red-400',
      pulse: false,
      label: 'Error en sincronización',
      icon: <AlertCircle size={11} />,
    },
  };

  const { color, pulse, label, icon } = configs[mode];

  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 select-none">
      <span className="relative flex h-2.5 w-2.5">
        {pulse && (
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-60`} />
        )}
        <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${color}`} />
      </span>
      <span className="flex items-center gap-1">
        {icon}
        {label}
      </span>
    </div>
  );
};

// ── Toast de auto-sync ────────────────────────────────────────────────────────
const showAutoSyncToast = () =>
  toast.success('Plane tiene cambios — actualizando automáticamente…', {
    icon: '⚡',
    duration: 5000,
    style: { fontWeight: 600, fontSize: 13 },
  });

// ═════════════════════════════════════════════════════════════════════════════
const Dashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [stats, setStats]           = useState<PlaneStats | null>(null);
  const [recentIssues, setRecentIssues] = useState<RecentIssue[]>([]);
  const [loading, setLoading]       = useState(true);
  const [syncing, setSyncing]       = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [hasUpdates, setHasUpdates] = useState(false);
  const [refreshMode, setRefreshMode] = useState<RefreshMode>('idle');

  // ── Carga desde BD local (rápido, sin Plane API) ─────────────────────────
  const fetchLocalData = useCallback(async (initial = false) => {
    try {
      if (initial) setLoading(true);
      const [s, i] = await Promise.all([
        planeService.getStats(),
        planeService.getRecentIssues(),
      ]);
      setStats(s);
      setRecentIssues(i);
      setLastUpdate(new Date());
      setHasUpdates(false);
    } catch (e) {
      console.error('Dashboard fetch error', e);
    } finally {
      if (initial) setLoading(false);
    }
  }, []);

  // ── Auto-sync autónomo: detecta cambios en Plane y sincroniza solo ────────
  const handleAutoSync = useCallback(async () => {
    showAutoSyncToast();
    setSyncing(true);
    try {
      await planeService.syncData();
      await fetchLocalData(false);
    } catch {
      // silencioso — el LiveIndicator mostrará "error"
    } finally {
      setSyncing(false);
    }
  }, [fetchLocalData]);

  // ── Carga inicial ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (user) fetchLocalData(true);
  }, [user, fetchLocalData]);

  // ── Hook de refresco autónomo ─────────────────────────────────────────────
  useAutoRefresh({
    enabled: !!user && !loading,
    localRefreshMs: 60_000,   // re-render desde BD local cada 60 s
    planeCheckMs:   60_000,   // detectar cambios en Plane cada 60 s
    onLocalRefresh: () => fetchLocalData(false),
    onAutoSync:     handleAutoSync,
    checkUpdates:   planeService.checkUpdates,
    onModeChange:   setRefreshMode,
  });

  // ── Sincronización manual ─────────────────────────────────────────────────
  const handleManualSync = async () => {
    setSyncing(true);
    setHasUpdates(false);
    setRefreshMode('syncing');
    try {
      await planeService.syncData();
      await fetchLocalData(false);
      toast.success('¡Sincronización manual exitosa!');
      setRefreshMode('idle');
    } catch {
      toast.error('Error al sincronizar');
      setRefreshMode('error');
    } finally {
      setSyncing(false);
    }
  };

  if (!user) return null;

  return (
    <div className="flex h-screen bg-[#F8FAFC] overflow-hidden font-sans text-slate-900">
      {/* SIDEBAR */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 280 : 80 }}
        className="hidden lg:flex flex-col bg-white border-r border-slate-200 z-50 transition-all duration-300 shadow-[4px_0_24px_rgba(0,0,0,0.02)]"
      >
        <div className="p-6 h-20 flex items-center justify-between">
          {sidebarOpen ? <Logo variant="color" className="h-10" /> : <ShieldCheck className="text-medellin-blue mx-auto" size={28} />}
        </div>
        <nav className="flex-1 px-4 py-4 space-y-2 overflow-y-auto">
          <SidebarItem icon={<LayoutDashboard size={20} />} label="Monitor Operativo" active onClick={() => navigate('/dashboard')} sidebarOpen={sidebarOpen} />
          <SidebarItem icon={<LayoutIcon size={20} />} label="Módulos de Gestión" onClick={() => navigate('/modules')} sidebarOpen={sidebarOpen} />
          <SidebarItem icon={<Search size={20} />} label="Búsqueda Global" sidebarOpen={sidebarOpen} />
          <SidebarItem icon={<Settings size={20} />} label="Configuración" sidebarOpen={sidebarOpen} />
        </nav>
        <div className="p-4 border-t border-slate-100">
          <button
            onClick={() => logout()}
            className="flex items-center space-x-3 w-full p-3 rounded-xl hover:bg-red-50 text-slate-500 hover:text-red-600 transition-all"
          >
            <LogOut size={20} />
            {sidebarOpen && <span className="text-sm font-bold">Cerrar Sesión</span>}
          </button>
        </div>
      </motion.aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* TOPBAR */}
        <header className="h-20 bg-white/80 backdrop-blur-md border-b border-slate-200 px-8 flex items-center justify-between sticky top-0 z-40">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
            <Menu size={20} />
          </button>
          <div className="flex items-center space-x-6">
            {/* Indicador LIVE */}
            <LiveIndicator mode={refreshMode} lastUpdate={lastUpdate} />

            <button className="p-2 text-slate-400 hover:text-slate-600 relative">
              <Bell size={20} />
              <span className="absolute top-2 right-2 h-2 w-2 bg-red-500 rounded-full ring-2 ring-white" />
            </button>

            <div className="flex items-center pl-4 border-l border-slate-200">
              <div className="mr-3 text-right">
                <p className="text-sm font-bold text-slate-900 leading-none">{user.full_name}</p>
                <p className="text-[10px] font-black text-medellin-blue uppercase tracking-tighter mt-1">{user.role}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-black text-lg shadow-lg">
                {user.full_name.charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* VIEWPORT */}
        <main className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <div className="max-w-[1600px] mx-auto space-y-8">
            <DashboardHeader
              onSync={handleManualSync}
              syncing={syncing}
              lastUpdate={lastUpdate}
              hasUpdates={hasUpdates}
            />

            <StatsGrid stats={stats} loading={loading} />

            <div className="w-full">
              <ModuleProgress stats={stats} loading={loading} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
              <div className="xl:col-span-4 h-full">
                <DistributionChart
                  title="Distribución Operativa"
                  data={stats?.stateDistribution || {}}
                  loading={loading}
                />
              </div>
              <div className="xl:col-span-8 h-full">
                <ActivityTable
                  items={recentIssues.map(i => ({
                    id: i.displayId || i.id,
                    name: i.name,
                    status: i.status,
                    statusGroup: i.statusGroup || 'backlog',
                    priority: i.priority,
                    modules: i.modules,
                    updatedAt: i.updatedAt,
                  }))}
                  loading={loading}
                />
              </div>
            </div>
          </div>

          <footer className="mt-12 py-8 border-t border-slate-200 flex justify-between items-center text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
            <div className="flex items-center">
              <ShieldCheck size={14} className="mr-2 text-medellin-blue" />
              Medellín GC-Monitor v2.0 — Enterprise Edition
            </div>
            <div>© 2024 Alcaldía de Medellín — Conectado a Plane API</div>
          </footer>
        </main>
      </div>
    </div>
  );
};

const SidebarItem = ({ icon, label, active = false, sidebarOpen, onClick }: any) => (
  <button
    onClick={onClick}
    className={`flex items-center space-x-3 w-full p-3 rounded-xl transition-all
      ${active ? 'bg-blue-50 text-medellin-blue shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}
  >
    <div className={`${active ? 'text-medellin-blue' : 'text-slate-400'}`}>{icon}</div>
    {sidebarOpen && <span className="text-sm font-bold truncate">{label}</span>}
  </button>
);

export default Dashboard;
