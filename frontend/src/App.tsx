import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import LoginForm from './components/LoginForm';
import Dashboard from './pages/Dashboard';
import ModulesPage from './pages/Modules';
import AchievementsPage from './pages/Achievements';
import AnalyticsPage from './pages/Analytics';
import ProtectedRoute from './components/ProtectedRoute';
import Settings from './pages/Settings';

import { AuthProvider } from './context/AuthContext';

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
              path="/achievements"
              element={<ProtectedRoute><AchievementsPage /></ProtectedRoute>}
            />
            <Route
              path="/analytics"
              element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>}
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
