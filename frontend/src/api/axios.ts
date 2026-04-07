import axios from 'axios';

/**
 * CONFIGURACIÓN DE RED DE ALTA DISPONIBILIDAD
 * Asegura que todas las llamadas incluyan el prefijo api/v1 correctamente.
 */
const getBaseURL = () => {
  // 1. Obtener datos del navegador para autodetección
  const { protocol, hostname } = window.location;
  const backendPort = '8000';
  
  // 2. Prioridad: Variable de entorno (siempre que no sea localhost hardcoded)
  let envUrl = import.meta.env.VITE_API_URL || '';
  
  // Si la URL es localhost o 127.0.0.1, preferimos usar el hostname actual del navegador
  // Esto permite que el Docker funcione tanto en localhost como en una red local
  const isLocal = envUrl.includes('localhost') || envUrl.includes('127.0.0.1');
  
  if (envUrl && !isLocal) {
    envUrl = envUrl.replace(/\/$/, '');
    if (!envUrl.includes('/api/v1')) {
      envUrl = `${envUrl}/api/v1`;
    }
    return `${envUrl}/`;
  }

  // 3. Fallback: Autodetección inteligente basada en el host que sirve el frontend
  // Usamos el mismo host del navegador pero con el puerto del backend (8000)
  return `${protocol}//${hostname}:${backendPort}/api/v1/`;
};

const api = axios.create({
  baseURL: getBaseURL(),
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

console.log("🛡️ [Network] API Gateway:", api.defaults.baseURL);

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('token');
      // No redirigir si ya estamos en el login para evitar bucles
      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
