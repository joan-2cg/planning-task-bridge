import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import LoginForm from './components/LoginForm';
import Dashboard from './pages/Dashboard';
import ModulesPage from './pages/Modules';
import ProtectedRoute from './components/ProtectedRoute';
import Settings from './pages/Settings';

import { AuthProvider } from './context/AuthContext';

// Placeholders para rutas aún no implementadas — renderizan la misma UI de módulos
import DashboardLayout from './components/layout/DashboardLayout';

const ComingSoon = ({ title }: { title: string }) => (
  <DashboardLayout>
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <div className="w-16 h-16 rounded-2xl bg-premium-blue/10 border border-premium-blue/20 flex items-center justify-center mb-4">
        <span className="text-2xl">🚧</span>
      </div>
      <h2 className="text-2xl font-bold text-white mb-2">{title}</h2>
      <p className="text-white/50 text-sm">Esta sección está en desarrollo (HU-09)</p>
    </div>
  </DashboardLayout>
);

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen w-full bg-premium-dark selection:bg-blue-500/30">
          <Routes>
            <Route path="/" element={<LoginForm />} />
            <Route path="/login" element={<LoginForm />} />
            <Route 
              path="/dashboard" 
              element={<ProtectedRoute><Dashboard /></ProtectedRoute>} 
            />
            <Route 
              path="/modules" 
              element={<ProtectedRoute><ModulesPage /></ProtectedRoute>} 
            />
            <Route 
              path="/kanban" 
              element={<ProtectedRoute><ModulesPage /></ProtectedRoute>} 
            />

            <Route 
              path="/settings" 
              element={<ProtectedRoute><Settings /></ProtectedRoute>} 
            />
            {/* Redirigir rutas desconocidas al dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <Toaster position="top-right" toastOptions={{ style: { background: '#1e293b', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } }} />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
