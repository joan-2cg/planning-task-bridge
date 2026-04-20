import React, { useState, useEffect } from 'react';
import { LayoutGrid, Calendar, RefreshCw, Zap, X, Bell } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

interface DashboardHeaderProps {
  onSync: () => void;
  syncing: boolean;
  lastUpdate: Date;
  hasUpdates?: boolean;
}

const DashboardHeader: React.FC<DashboardHeaderProps> = ({ onSync, syncing, lastUpdate, hasUpdates }) => {
  const [dismissed, setDismissed] = useState(false);

  // Cada vez que llegan nuevas notificaciones, resetear el estado de "descartado"
  useEffect(() => {
    if (hasUpdates) setDismissed(false);
  }, [hasUpdates]);

  const showBanner = hasUpdates && !syncing && !dismissed;

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-200 pb-8">
      {/* Título */}
      <div className="space-y-2">
        <div className="flex items-center space-x-2 text-medellin-blue mb-1">
          <LayoutGrid size={16} className="lg:w-[18px] lg:h-[18px]" />
          <span className="text-[10px] lg:text-xs font-black uppercase tracking-[0.2em] lg:tracking-[0.3em] bg-blue-50 px-2 py-0.5 rounded">Monitor Real-Time</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-end gap-2 sm:gap-4">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tighter leading-tight">
            Resumen Operativo
          </h1>
          <div className="flex items-center text-[10px] font-bold text-slate-400 uppercase tracking-widest sm:pb-1.5 sm:border-l sm:border-slate-200 sm:pl-4 h-auto sm:h-8">
            <span className={`w-1.5 h-1.5 rounded-full mr-2 ${syncing ? 'bg-amber-400 animate-pulse' : 'bg-green-500'}`}></span>
            {lastUpdate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        </div>
      </div>

      {/* Controles */}
      <div className="flex flex-wrap items-center gap-3">

        {/* ── Contenedor del botón Sync + Notificación ── */}
        <div className="relative">

          {/* Botón Sincronizar */}
          <button 
            id="btn-sync-plane"
            onClick={onSync}
            disabled={syncing}
            className={`relative flex items-center rounded-xl px-4 py-2.5 shadow-sm transition-all duration-300 disabled:opacity-50 font-semibold text-sm
              ${hasUpdates
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-orange-200 shadow-md hover:from-orange-600 hover:to-amber-600'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
              }`}
          >
            <RefreshCw size={16} className={`mr-2 transition-transform ${syncing ? 'animate-spin' : ''}`} />
            Sincronizar Plane
            {/* Punto de notificación pulsante */}
            {hasUpdates && !dismissed && (
              <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-orange-500 border-2 border-white"></span>
              </span>
            )}
          </button>

          {/* ── Banner de notificación ── */}
          <AnimatePresence>
            {showBanner && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="absolute top-full mt-2 right-0 z-50 min-w-[270px]"
              >
                <div className="relative bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-white/10">
                  {/* Barra de acento naranja */}
                  <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-orange-400 via-amber-400 to-orange-400" />
                  
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      {/* Ícono + Texto */}
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 h-8 w-8 rounded-full bg-orange-500/20 flex items-center justify-center ring-1 ring-orange-500/30">
                          <Zap size={14} className="text-orange-400" />
                        </div>
                        <div>
                          <p className="text-white text-xs font-bold leading-snug">
                            Cambios detectados en Plane
                          </p>
                          <p className="text-white/50 text-[11px] mt-1 leading-relaxed">
                            Se realizaron actualizaciones en el proyecto. Sincroniza el sistema para ver los últimos cambios.
                          </p>
                        </div>
                      </div>
                      {/* Botón descartar */}
                      <button
                        onClick={(e) => { e.stopPropagation(); setDismissed(true); }}
                        className="flex-shrink-0 text-white/30 hover:text-white/70 transition-colors mt-0.5"
                        title="Descartar"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {/* CTA */}
                    <button
                      onClick={() => { setDismissed(true); onSync(); }}
                      className="mt-3 w-full py-2 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold hover:from-orange-600 hover:to-amber-600 transition-all flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw size={12} />
                      Actualizar ahora
                    </button>
                  </div>
                </div>

                {/* Flecha apuntando al botón */}
                <div className="absolute -top-1.5 right-6 w-3 h-3 bg-slate-900 rotate-45 border-l border-t border-white/10" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Fecha */}
        <div className="flex items-center bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-500 shadow-sm">
          <Calendar size={16} className="mr-2" />
          <span className="text-sm font-semibold">
            {new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
        </div>
      </div>
    </div>
  );
};

export default DashboardHeader;
