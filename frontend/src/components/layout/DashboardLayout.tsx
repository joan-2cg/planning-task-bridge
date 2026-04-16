import React, { ReactNode } from 'react';
import { LayoutDashboard, ListTodo, Layers, Settings as SettingsIcon, LogOut } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Logo from '../Logo';

interface DashboardLayoutProps {
  children: ReactNode;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const menuItems = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
    { icon: Layers, label: 'Módulos Legales', path: '/modules' },
    { icon: SettingsIcon, label: 'Configuración', path: '/settings' },
  ];

  return (
    <div className="min-h-screen bg-medellin-blue relative overflow-hidden flex">
      {/* Background Effects */}
      <div className="absolute inset-0 bg-grid-white opacity-20 pointer-events-none"></div>
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-premium-blue/20 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2"></div>
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-medellin-violet/10 blur-[100px] rounded-full translate-y-1/2 -translate-x-1/2"></div>

      {/* Sidebar */}
      <aside className="w-64 glass-panel border-r border-white/10 flex flex-col z-10">
        <div className="p-6">
          <Logo />
        </div>

        <nav className="flex-1 px-4 space-y-2 py-4">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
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
      </aside>

      {/* Main Content */}
      <main className="flex-1 relative z-10 overflow-y-auto">
        <header className="h-16 border-b border-white/5 px-8 flex items-center justify-between glass-panel sticky top-0 backdrop-blur-md">
          <h2 className="text-white/80 font-semibold text-lg">
            {menuItems.find(m => m.path === location.pathname)?.label || 'Panel de Control'}
          </h2>
          <div className="flex items-center space-x-4">
            <div className="flex flex-col items-end">
              <span className="text-sm font-medium text-white">Admin</span>
              <span className="text-[10px] text-white/40">Centro de Gestión de Proyectos</span>
            </div>
            <div className="w-10 h-10 rounded-full bg-premium-indigo/20 border border-premium-indigo/30 flex items-center justify-center text-premium-indigo font-bold">
              A
            </div>
          </div>
        </header>

        <div className="p-8">
          {children}
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
