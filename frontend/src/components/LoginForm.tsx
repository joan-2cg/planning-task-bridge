import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { User, Lock, ArrowRight, Loader2, Globe } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import Logo from './Logo';

const LoginForm = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // 🛡️ Saneamiento de entradas para prevenir errores de caracteres invisibles
      const trimmedEmail = email.trim();
      const trimmedPassword = password.trim();

      // Llamada al backend con credenciales saneadas
      const response = await api.post('auth/login', { 
        email: trimmedEmail, 
        password: trimmedPassword 
      });

      const { access_token } = response.data;
      await login(access_token);

      toast.success('Sesión iniciada correctamente');
      navigate('/dashboard');
    } catch (error: any) {
      console.error("Login Error:", error.response || error);
      const detail = error.response?.data?.detail || 'Error de conexión con el sistema';
      toast.error(detail);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-6 relative bg-[#020617]">
      {/* Fondo con patrón de puntos sutil */}
      <div className="absolute inset-0 z-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:20px_20px]" />
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }} 
        animate={{ opacity: 1, scale: 1 }} 
        className="w-full max-w-[460px] z-10"
      >
        <div className="bg-slate-900/40 backdrop-blur-3xl p-8 md:p-12 rounded-[2.5rem] border border-white/10 shadow-2xl">
          <div className="flex flex-col items-center mb-10 text-center">
            <Logo className="w-48 md:w-56 h-auto mb-8" variant="color" />
            <h1 className="text-2xl font-black text-white">
              Centro de <span className="text-blue-500">Gestión de Proyectos</span>
            </h1>
            <div className="flex items-center space-x-2 text-white/40 mt-2">
              <Globe size={10} />
              <p className="text-[10px] font-bold uppercase tracking-widest leading-none">
                Alcaldía de Medellín
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest ml-1">
                Email / Usuario
              </label>
              <div className="relative group">
                <User 
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-blue-500 transition-colors" 
                  size={18} 
                />
                <input 
                  type="email" 
                  required 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  className="w-full pl-12 pr-4 py-4 bg-white/5 border border-white/10 rounded-2xl outline-none text-white focus:border-blue-500 transition-all text-sm font-medium" 
                  placeholder="admin@medellin.gov.co" 
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest ml-1">
                Contraseña
              </label>
              <div className="relative group">
                <Lock 
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 group-focus-within:text-blue-500 transition-colors" 
                  size={18} 
                />
                <input 
                  type="password" 
                  required 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  className="w-full pl-12 pr-4 py-4 bg-white/5 border border-white/10 rounded-2xl outline-none text-white focus:border-blue-500 transition-all text-sm font-medium" 
                  placeholder="••••••••" 
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={isLoading} 
              className="w-full h-[60px] bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold uppercase tracking-widest transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 shadow-lg shadow-blue-600/20"
            >
              {isLoading ? (
                <Loader2 className="animate-spin" size={20} />
              ) : (
                <span className="flex items-center">
                  Iniciar Sesión
                  <ArrowRight className="ml-2" size={18} />
                </span>
              )}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

export default LoginForm;
