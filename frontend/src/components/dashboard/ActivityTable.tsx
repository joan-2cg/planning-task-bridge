import React from 'react';
import { FileText, Clock, Tag, AlertCircle } from 'lucide-react';
import { LabelItem } from '../../api/plane';

interface ActivityItem {
  id: string;
  name: string;
  status: string;
  statusGroup: string;
  priority: string | null;
  labels: LabelItem[];
  modules: string[];
  updatedAt: string;
  displayId?: string;
}

interface ActivityTableProps {
  items: ActivityItem[];
  loading: boolean;
  onShowFullAudit?: () => void;
  isLoadingFull?: boolean;
}

const ActivityTable: React.FC<ActivityTableProps> = ({ items, loading, onShowFullAudit, isLoadingFull }) => {
  const getStatusStyle = (group: string, status: string) => {
    const s = status.toUpperCase();
    if (s === 'CERTIFIED' || s === 'CERTIFICADO' || group === 'completed') 
      return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (s === 'IN PROGRESS' || s === 'EN PROGRESO' || s === 'EN EJECUCIÓN' || group === 'started') 
      return 'bg-amber-100 text-amber-700 border-amber-200'; // Amarillo-Naranja
    if (s === 'IN REVIEW' || s === 'EN REVISIÓN' || s === 'REVISIÓN') 
      return 'bg-purple-100 text-purple-700 border-purple-200'; // Morado
    if (s === 'BLOCKED' || s === 'BLOQUEADO' || s === 'BLOQUEADAS') 
      return 'bg-red-100 text-red-700 border-red-200';
    if (s === 'PLANNED' || s === 'PLANEADO') 
      return 'bg-blue-100 text-blue-700 border-blue-200'; // Azul
    if (s === 'CANCELLED' || s === 'CANCELADO')
        return 'bg-slate-100 text-slate-500 border-slate-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getPriorityStyle = (priority: string | null) => {
    switch (priority?.toLowerCase()) {
      case 'urgent': return 'text-red-600';
      case 'high': return 'text-orange-600';
      case 'medium': return 'text-blue-600';
      case 'low': return 'text-slate-500';
      default: return 'text-slate-400';
    }
  };

  return (
    <div className="bg-white rounded-[2rem] border border-slate-200/60 shadow-sm overflow-hidden flex flex-col h-full transition-all duration-500 hover:shadow-2xl hover:shadow-blue-500/5">
      <div className="p-8 border-b border-slate-100 bg-gradient-to-r from-slate-50/50 to-white flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <div className="p-3 bg-blue-50 text-medellin-blue rounded-2xl">
            <FileText size={22} strokeWidth={2.5} />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight uppercase italic leading-none">
              Auditoría de Actividad
            </h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Sincronización en tiempo real con Plane</p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
          </span>
          <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Live Sync</span>
        </div>
      </div>
      <div className="overflow-auto max-h-[600px] scroll-smooth custom-scrollbar">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-white/90 backdrop-blur-md z-10">
            <tr className="text-slate-400 text-[10px] uppercase tracking-[0.2em] border-b border-slate-100">
              <th className="px-8 py-5 font-black">Tarea / Proceso Estratégico</th>
              <th className="px-8 py-5 font-black text-center">Módulo</th>
              <th className="px-8 py-5 font-black text-center">Estado Operativo</th>
              <th className="px-8 py-5 font-black text-center">Prioridad</th>
              <th className="px-8 py-5 font-black text-right">Ejecución</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {loading ? (
              [1, 2, 3, 4, 5, 6].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td colSpan={5} className="px-8 py-6">
                    <div className="flex items-center space-x-4">
                      <div className="w-10 h-10 bg-slate-100 rounded-xl"></div>
                      <div className="space-y-2 flex-1">
                         <div className="h-4 bg-slate-100 rounded w-1/2"></div>
                         <div className="h-3 bg-slate-50 rounded w-1/4"></div>
                      </div>
                    </div>
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-8 py-16 text-center">
                  <div className="flex flex-col items-center">
                    <div className="p-4 bg-slate-50 rounded-full mb-3 text-slate-200">
                      <FileText size={40} />
                    </div>
                    <p className="text-sm font-bold text-slate-400 italic">No hay registros de actividad en las últimas 24h</p>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 transition-all duration-300 group">
                  <td className="px-8 py-5">
                    <div className="flex flex-col">
                      <span className="text-sm font-black text-slate-900 group-hover:text-medellin-blue transition-colors duration-300 leading-tight">
                        {item.name}
                      </span>
                      <div className="flex items-center mt-1 space-x-3">
                         <span className="text-[10px] text-slate-400 font-black font-mono tracking-tighter">#{item.displayId || item.id.substring(0, 8)}</span>
                         {item.labels && item.labels.length > 0 && (
                            <div className="flex gap-1">
                               {item.labels.slice(0, 2).map((l, idx) => (
                                 <span key={idx} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: l.color }} title={l.name} />
                               ))}
                            </div>
                         )}
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-5 text-center">
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {item.modules.slice(0, 1).map((mod, idx) => (
                        <span key={idx} className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[9px] font-black uppercase tracking-tighter border border-slate-200/50">
                          <Tag size={10} className="mr-1.5 opacity-50" />
                          {mod}
                        </span>
                      ))}
                      {item.modules.length > 1 && (
                        <span className="text-[9px] font-black text-slate-300 flex items-center">+{item.modules.length - 1}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-8 py-5 text-center">
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-[9px] font-black border uppercase tracking-widest shadow-sm shadow-blue-500/5 ${getStatusStyle(item.statusGroup, item.status)}`}>
                      <span className="w-1 h-1 rounded-full bg-current mr-2 animate-pulse" />
                      {(() => {
                        const s = item.status.toUpperCase();
                        const translations: Record<string, string> = {
                          'PLANNED': 'Planeado',
                          'IN PROGRESS': 'En Ejecución',
                          'IN REVIEW': 'En Revisión',
                          'CERTIFIED': 'Certificado',
                          'CANCELLED': 'Cancelado',
                          'BLOCKED': 'Bloqueado',
                          'BACKLOG': 'Backlog'
                        };
                        return translations[s] || item.status;
                      })()}
                    </span>
                  </td>
                  <td className="px-8 py-5 text-center">
                    <div className={`flex items-center justify-center text-[10px] font-black uppercase tracking-tighter ${getPriorityStyle(item.priority)}`}>
                      <AlertCircle size={12} className="mr-1.5 opacity-70" />
                      {(!item.priority || item.priority.toLowerCase() === 'none') ? 'Estándar' : item.priority}
                    </div>
                  </td>
                  <td className="px-8 py-5 text-right">
                    <div className="flex flex-col items-end">
                      <div className="flex items-center text-slate-900 text-[10px] font-black uppercase tracking-tighter">
                         <span className="text-slate-400 mr-2">
                           {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) : '--'}
                         </span>
                         <div className="px-2 py-1 bg-slate-50 rounded text-medellin-blue ring-1 ring-slate-100">
                           {item.updatedAt ? new Date(item.updatedAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false }) : '--:--'}
                         </div>
                      </div>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {onShowFullAudit && (
        <div className="p-6 bg-slate-50/30 border-t border-slate-50 mt-auto">
          <button 
            onClick={onShowFullAudit}
            disabled={isLoadingFull}
            className="w-full py-4 text-medellin-blue text-[11px] font-black uppercase tracking-[0.25em] bg-white border border-blue-100 rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 disabled:opacity-50"
          >
            {isLoadingFull ? 'Extrayendo Datos...' : 'Ver actividad completa'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ActivityTable;
