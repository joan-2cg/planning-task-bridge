import React, { ReactNode, useState } from 'react';
import { LayoutDashboard, Layers, Settings as SettingsIcon, LogOut, Menu, X, ShieldCheck, BarChart3, Trophy } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import Logo from '../Logo';

interface DashboardLayoutProps {
  children: ReactNode;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const menuItems = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
    { icon: Layers, label: 'Módulos Legales', path: '/modules' },
    { icon: Trophy, label: 'Logros', path: '/achievements' },
    { icon: BarChart3, label: 'Analítica', path: '/analytics' },
    { icon: SettingsIcon, label: 'Configuración', path: '/settings' },
  ];

  const handleNavigate = (path: string) => {
    navigate(path);
    setIsMobileMenuOpen(false);
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="pt-12 pb-6 px-10 flex items-center justify-center min-h-[120px]">
        <div className="w-full transform group-hover:scale-[1.02] transition-all duration-700">
          <Logo className="!overflow-visible" />
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-2 pt-20">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => handleNavigate(item.path)}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-300 ${isActive
                ? 'bg-premium-blue/20 text-premium-blue border border-premium-blue/30 shadow-[0_0_15px_rgba(14,165,233,0.15)]'
                : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
            >
              <item.icon size={20} />
              <span className="font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/5">
        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="w-full flex items-center space-x-3 px-4 py-3 text-white/60 hover:text-red-400 hover:bg-red-400/5 rounded-xl transition-all group"
        >
          <LogOut size={20} className="group-hover:rotate-12 transition-transform" />
          <span className="font-medium">Cerrar Sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-medellin-blue relative overflow-hidden flex flex-col lg:flex-row">
      {/* Background Effects */}
      <div className="absolute inset-0 bg-grid-white opacity-20 pointer-events-none"></div>
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-premium-blue/20 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-medellin-violet/10 blur-[100px] rounded-full translate-y-1/2 -translate-x-1/2"></div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 glass-panel border-r border-white/10 flex-col z-20">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar (AnimatePresence) */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            {/* Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40 lg:hidden"
            />

            {/* Slide-in menu */}
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-72 bg-medellin-blue border-r border-white/10 z-50 lg:hidden shadow-2xl"
            >
              <SidebarContent />
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="absolute top-6 right-6 p-2 text-white/60 hover:text-white"
              >
                <X size={24} />
              </button>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden relative z-10">
        <header className="h-16 border-b border-white/5 px-4 lg:px-8 flex items-center justify-between glass-panel sticky top-0 backdrop-blur-md z-30">
          <div className="flex items-center">
            {/* Burger Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 mr-3 text-white/80 hover:bg-white/10 rounded-lg transition-colors"
            >
              <Menu size={24} />
            </button>
            <h2 className="text-white/80 font-semibold text-base lg:text-lg truncate max-w-[200px] sm:max-w-none">
              {menuItems.find(m => m.path === location.pathname)?.label || 'Panel de Control'}
            </h2>
          </div>

          <div className="flex items-center space-x-3 lg:space-x-4">
            <div className="flex flex-col items-end hidden sm:flex">
              <span className="text-sm font-medium text-white">Admin</span>
              <span className="text-[10px] text-white/40">Gestión de Proyectos</span>
            </div>
            <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-premium-indigo/20 border border-premium-indigo/30 flex items-center justify-center text-premium-indigo font-bold text-sm lg:text-base">
              A
            </div>
          </div>
        </header>

        {/* Scrollable Area with Dynamic Frame Master */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 lg:p-6 relative bg-slate-950/20">
          <div className="max-w-[1700px] mx-auto min-h-full relative py-2 lg:py-4 px-2 lg:px-4">
            {/* The Dynamic Frame Effect - Premium Recuadro */}
            <div className="absolute inset-0 rounded-[3rem] border border-white/5 pointer-events-none opacity-40 hidden lg:block shadow-[0_0_80px_rgba(30,58,138,0.1)]" />
            <div className="absolute -inset-[2px] rounded-[3.1rem] border border-white/[0.03] pointer-events-none hidden lg:block shadow-[inset_0_0_20px_rgba(255,255,255,0.01)]" />

            <div className="relative z-10">
              {children}
            </div>
          </div>

          <footer className="mt-12 py-8 border-t border-white/5 flex flex-col sm:flex-row justify-between items-center text-[10px] font-bold text-white/20 uppercase tracking-[0.2em] gap-4 text-center">
            <div className="flex items-center">
              <ShieldCheck size={14} className="mr-2" />
              Medellín GC-Monitor v2.0
            </div>
            <div>© 2026 Alcaldía de Medellín — Todos los derechos reservados.</div>
          </footer>
        </div>
      </div>
    </div>
  );
};

export default DashboardLayout;
