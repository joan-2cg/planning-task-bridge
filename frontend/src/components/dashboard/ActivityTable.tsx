import React from 'react';
import { FileText, Clock, Tag, AlertCircle } from 'lucide-react';

interface ActivityItem {
  id: string;
  name: string;
  status: string;
  statusGroup: string;
  priority: string | null;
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
      return 'bg-green-100 text-green-700 border-green-200';
    if (s === 'IN PROGRESS' || s === 'EN PROGRESO' || s === 'EN EJECUCIÓN' || group === 'started') 
      return 'bg-blue-100 text-blue-700 border-blue-200';
    if (s === 'IN REVIEW' || s === 'EN REVISIÓN' || s === 'REVISIÓN') 
      return 'bg-purple-100 text-purple-700 border-purple-200';
    if (s === 'BLOCKED' || s === 'BLOQUEADO') 
      return 'bg-red-100 text-red-700 border-red-200';
    if (s === 'PLANNED' || s === 'PLANEADO') 
      return 'bg-amber-100 text-amber-700 border-amber-200';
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
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-full">
      <div className="p-6 border-b border-slate-200 bg-slate-50/50 flex justify-between items-center">
        <h2 className="text-lg font-bold text-slate-900 flex items-center">
          <FileText size={20} className="mr-2 text-medellin-blue" />
          Historial de Actividad Reciente
        </h2>
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-100 px-2 py-1 rounded">Real-Time</span>
        </div>
      </div>
      <div className="overflow-auto max-h-[500px]">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-white z-10 shadow-sm">
            <tr className="text-slate-400 text-[10px] uppercase tracking-widest border-b border-slate-100 bg-slate-50/90 backdrop-blur-sm">
              <th className="px-6 py-4 font-bold">Tarea / Proceso</th>
              <th className="px-6 py-4 font-bold text-center">Módulo</th>
              <th className="px-6 py-4 font-bold text-center">Estado</th>
              <th className="px-6 py-4 font-bold text-center">Prioridad</th>
              <th className="px-6 py-4 font-bold text-right">Actualización</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              [1, 2, 3, 4, 5].map((i) => (
                <tr key={i} className="animate-pulse">
                  <td colSpan={5} className="px-6 py-5 h-20 bg-white">
                    <div className="h-4 bg-slate-100 rounded w-3/4 mb-2"></div>
                    <div className="h-3 bg-slate-50 rounded w-1/2"></div>
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-slate-400 text-sm italic">
                  No hay actividad reciente registrada
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-all duration-200 group">
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-slate-800 line-clamp-1 group-hover:text-medellin-blue transition-colors">
                        {item.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono mt-0.5">#{item.displayId || item.id}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex flex-wrap justify-center gap-1">
                      {item.modules.map((mod, idx) => (
                        <span key={idx} className="flex items-center text-[9px] font-black bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md uppercase tracking-tighter">
                          <Tag size={8} className="mr-1" />
                          {mod}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className={`inline-block px-2.5 py-1 rounded-full text-[9px] font-black border uppercase tracking-wider ${getStatusStyle(item.statusGroup, item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className={`flex items-center justify-center text-[10px] font-bold uppercase ${getPriorityStyle(item.priority)}`}>
                      <AlertCircle size={10} className="mr-1" />
                      {(!item.priority || item.priority.toLowerCase() === 'none') ? 'Sin prioridad' : item.priority}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex flex-col items-end">
                      <div className="flex items-center text-slate-500 text-[10px] font-bold uppercase tracking-tighter">
                        <Clock size={10} className="mr-1 text-slate-300" />
                        {item.updatedAt ? (
                          <>
                            <span className="text-slate-400 mr-1">
                              {new Date(item.updatedAt).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', timeZone: 'America/Bogota' })}
                            </span>
                            <span className="text-medellin-blue">
                              {new Date(item.updatedAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' })}
                            </span>
                          </>
                        ) : '---'}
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
        <div className="p-4 bg-slate-50/50 border-t border-slate-100 mt-auto">
          <button 
            onClick={onShowFullAudit}
            disabled={isLoadingFull}
            className="w-full py-2 text-medellin-blue text-[11px] font-black uppercase tracking-widest hover:bg-white hover:shadow-sm border border-transparent hover:border-blue-100 rounded-lg transition-all flex items-center justify-center disabled:opacity-50"
          >
            {isLoadingFull ? 'Cargando...' : 'Ver Auditoría Completa'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ActivityTable;
