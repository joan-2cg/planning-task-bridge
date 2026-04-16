import React, { useState, useEffect } from 'react';
import { Save, RefreshCw, CheckCircle2, XCircle, Globe, Key, Building2, LayoutGrid, AlertCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { planeService } from '../api/plane';
import DashboardLayout from '../components/layout/DashboardLayout';
import { motion } from 'framer-motion';

interface ConfigItem {
  key: string;
  value: string;
  description?: string;
  updatedAt: string | null;
}

const isValidUUID = (uuid: string) => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return re.test(uuid);
};


const Settings: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<{ connected: boolean; message?: string } | null>(null);

  const [formData, setFormData] = useState({
    base_url: '',
    api_key: '',
    workspace_slug: '',
    project_id: ''
  });

  useEffect(() => {
    fetchConfigs();
  }, []);

  const fetchConfigs = async () => {
    try {
      setLoading(true);
      const configs: ConfigItem[] = await planeService.getSystemConfig();
      
      const newFormData = { ...formData };
      configs.forEach(item => {
        if (item.key === 'PLANE_BASE_URL') newFormData.base_url = item.value;
        if (item.key === 'PLANE_API_KEY') newFormData.api_key = item.value;
        if (item.key === 'PLANE_WORKSPACE_SLUG') newFormData.workspace_slug = item.value;
        if (item.key === 'PLANE_PROJECT_ID') newFormData.project_id = item.value;
      });
      
      setFormData(newFormData);
    } catch (error) {
      console.error('Error fetching configs:', error);
      toast.error('Error al cargar la configuración');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    if (!isValidUUID(formData.project_id)) {
      toast.error('El Project ID debe ser un UUID válido');
      return;
    }

    try {
      setSaving(true);
      await planeService.updatePlaneConfig({
        base_url: formData.base_url,
        api_key: formData.api_key,
        workspace_slug: formData.workspace_slug,
        project_id: formData.project_id
      });
      toast.success('Configuración guardada correctamente');
      setConnectionStatus(null); // Reset status to re-test
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || 'Error al guardar la configuración';
      toast.error(errorMsg);
    } finally {
      setSaving(false);
    }
  };


  const testConnection = async () => {
    if (!isValidUUID(formData.project_id)) {
      toast.error('El Project ID debe ser un UUID válido antes de probar la conexión');
      return;
    }

    try {
      setTesting(true);
      const result = await planeService.testConnection();
      setConnectionStatus(result);
      if (result.connected) {
        toast.success('Conexión exitosa con Plane');
      } else {
        toast.error(result.message || 'Error de conexión con Plane');
      }
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || 'Error al conectar con el servidor';
      setConnectionStatus({ connected: false, message: errorMsg });
      toast.error(errorMsg);
    } finally {
      setTesting(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="w-8 h-8 text-premium-blue animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Configuración del Sistema</h1>
          <p className="text-white/60">Gestiona la conexión estratégica con Plane API y ajustes de sincronización.</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-12">
          {/* Main Form */}
          <div className="md:col-span-2 space-y-6">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
            >
              {/* Header Style matches ActivityTable */}
              <div className="p-6 border-b border-slate-200 bg-slate-50/50 flex items-center">
                <div className="p-2 bg-medellin-blue/10 rounded-lg mr-4">
                  <Globe className="text-medellin-blue w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Conexión con Plane API</h3>
              </div>

              <form onSubmit={handleSave} className="p-8 space-y-6">
                <div className="space-y-5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">URL Base de la Instancia</label>
                    <div className="relative">
                      <input
                        type="url"
                        name="base_url"
                        value={formData.base_url}
                        onChange={handleInputChange}
                        placeholder="https://app.plane.so"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-medellin-blue/40 transition-all pl-10 text-sm font-medium"
                        required
                      />
                      <Globe className="absolute left-3.5 top-3.5 text-slate-300 w-4 h-4" />
                    </div>
                    <p className="mt-1.5 text-[10px] text-slate-400 italic">URL de tu instancia de Plane (SaaS o Self-hosted)</p>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">API Key</label>
                    <div className="relative">
                      <input
                        type="password"
                        name="api_key"
                        value={formData.api_key}
                        onChange={handleInputChange}
                        placeholder="••••••••••••••••"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-medellin-blue/40 transition-all pl-10 text-sm font-medium"
                        required
                      />
                      <Key className="absolute left-3.5 top-3.5 text-slate-300 w-4 h-4" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Workspace Slug</label>
                      <div className="relative">
                        <input
                          type="text"
                          name="workspace_slug"
                          value={formData.workspace_slug}
                          onChange={handleInputChange}
                          placeholder="nombre-workspace"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-medellin-blue/40 transition-all pl-10 text-sm font-medium"
                          required
                        />
                        <Building2 className="absolute left-3.5 top-3.5 text-slate-300 w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Project ID (UUID)</label>
                      <div className="relative">
                        <input
                          type="text"
                          name="project_id"
                          value={formData.project_id}
                          onChange={handleInputChange}
                          placeholder="00000000-0000..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-medellin-blue/40 transition-all pl-10 text-sm font-medium font-mono"
                          required
                        />
                        <LayoutGrid className="absolute left-3.5 top-3.5 text-slate-300 w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-6 flex flex-col sm:flex-row gap-4 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 bg-medellin-blue hover:bg-blue-700 text-white font-black text-xs uppercase tracking-widest py-3.5 px-6 rounded-xl transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center space-x-2 disabled:opacity-50"
                  >
                    {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
                  </button>
                  
                  <button
                    type="button"
                    onClick={testConnection}
                    disabled={testing}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs uppercase tracking-widest py-3.5 px-6 rounded-xl transition-all flex items-center justify-center space-x-2 disabled:opacity-50 border border-slate-200 shadow-sm"
                  >
                    {testing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    <span>{testing ? 'Probando...' : 'Test de Conexión'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>

          {/* Sidebar Status Info */}
          <div className="space-y-6">
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <div className="p-4 bg-slate-50/50 border-b border-slate-200">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Estado del Monitor</h4>
              </div>
              
              <div className="p-6">
                {connectionStatus ? (
                  <div className={`p-4 rounded-xl flex items-start space-x-3 ${connectionStatus.connected ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                    {connectionStatus.connected ? (
                      <CheckCircle2 size={18} className="text-green-600 mt-0.5" />
                    ) : (
                      <XCircle size={18} className="text-red-600 mt-0.5" />
                    )}
                    <div>
                      <p className={`text-sm font-black uppercase tracking-tight ${connectionStatus.connected ? 'text-green-700' : 'text-red-700'}`}>
                        {connectionStatus.connected ? 'Sincronizado' : 'Error'}
                      </p>
                      {connectionStatus.message && (
                        <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">{connectionStatus.message}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center space-x-3 text-slate-400">
                    <RefreshCw size={16} />
                    <p className="text-[11px] font-bold uppercase tracking-wider">No verificado</p>
                  </div>
                )}

                <div className="mt-6 pt-6 border-t border-slate-100 space-y-4">
                  <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    <span>Versión Core</span>
                    <span className="text-slate-900 bg-slate-100 px-2 py-0.5 rounded">v1.2.0</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    <span>Instancia</span>
                    <span className="text-medellin-blue">Docker-CentroGestion</span>
                  </div>
                </div>
              </div>
            </motion.div>

            <div className="p-6 bg-gradient-to-br from-medellin-blue to-blue-700 rounded-2xl shadow-lg shadow-blue-900/20 text-white">
              <h4 className="font-black text-xs uppercase tracking-widest mb-3 flex items-center">
                <AlertCircle size={14} className="mr-2" />
                Guía de Seguridad
              </h4>
              <p className="text-[11px] text-blue-100/80 leading-relaxed font-medium">
                Al guardar una nueva API Key, el Centro de Gestión de Proyectos actualizará automáticamente sus tareas de fondo. Asegúrate de que el Project ID sea un UUID válido de Plane.
              </p>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Settings;
