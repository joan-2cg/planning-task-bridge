import { useEffect, useRef, useCallback } from 'react';

export type RefreshMode = 'idle' | 'local-refreshing' | 'syncing' | 'error';

interface UseAutoRefreshOptions {
  /** Intervalo en ms para el re-render silencioso desde la BD local (default: 90s) */
  localRefreshMs?: number;
  /** Intervalo en ms para verificar cambios en Plane (default: 60s) */
  planeCheckMs?: number;
  /** Carga datos frescos de la BD local */
  onLocalRefresh: () => Promise<void>;
  /** Sincroniza con Plane y luego recarga datos (cuando se detectan cambios) */
  onAutoSync?: () => Promise<void>;
  /** Notificación opcional cuando se detectan cambios pero no se quiere auto-sync */
  onPlaneChangesDetected?: () => void;
  /** Consulta el endpoint check-updates */
  checkUpdates: () => Promise<{ has_changes: boolean }>;
  /** Notifica el modo actual al componente padre */
  onModeChange?: (mode: RefreshMode) => void;
  /** Activa/desactiva el hook */
  enabled?: boolean;
}

/**
 * Hook avanzado de refresco autónomo con dos capas:
 * 1. Refresco silencioso desde BD local cada `localRefreshMs` ms
 * 2. Detección de cambios en Plane cada `planeCheckMs` ms → auto-sincroniza o notifica
 */
export function useAutoRefresh({
  localRefreshMs = 45_000,
  planeCheckMs = 20_000,
  onLocalRefresh,
  onAutoSync,
  onPlaneChangesDetected,
  checkUpdates,
  onModeChange,
  enabled = true,
}: UseAutoRefreshOptions) {
  const localRefreshRef = useRef(onLocalRefresh);
  const autoSyncRef     = useRef(onAutoSync);
  const detectRef       = useRef(onPlaneChangesDetected);
  const checkRef        = useRef(checkUpdates);
  const modeRef         = useRef(onModeChange);
  const isRunning       = useRef(false); // evita ejecuciones solapadas

  useEffect(() => { localRefreshRef.current = onLocalRefresh; }, [onLocalRefresh]);
  useEffect(() => { autoSyncRef.current     = onAutoSync;      }, [onAutoSync]);
  useEffect(() => { detectRef.current       = onPlaneChangesDetected; }, [onPlaneChangesDetected]);
  useEffect(() => { checkRef.current        = checkUpdates;    }, [checkUpdates]);
  useEffect(() => { modeRef.current         = onModeChange;    }, [onModeChange]);

  const setMode = useCallback((mode: RefreshMode) => {
    modeRef.current?.(mode);
  }, []);

  // ── Capa 1: refresco silencioso de la BD local ────────────────────────────
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(async () => {
      if (isRunning.current) return;
      isRunning.current = true;
      setMode('local-refreshing');
      try {
        await localRefreshRef.current();
        setMode('idle');
      } catch {
        setMode('idle');
      } finally {
        isRunning.current = false;
      }
    }, localRefreshMs);
    return () => clearInterval(timer);
  }, [enabled, localRefreshMs, setMode]);

  // ── Capa 2: detección + acción cuando Plane tiene cambios ────────────────
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(async () => {
      if (isRunning.current) return;
      try {
        const { has_changes } = await checkRef.current();
        if (has_changes) {
          // Notificar primero
          if (detectRef.current) detectRef.current();
          
          // Auto-sync si está configurado
          if (autoSyncRef.current) {
            isRunning.current = true;
            setMode('syncing');
            try {
              await autoSyncRef.current();
              setMode('idle');
            } catch {
              setMode('error');
            } finally {
              isRunning.current = false;
            }
          }
        }
      } catch {
        // silencioso
      }
    }, planeCheckMs);
    return () => clearInterval(timer);
  }, [enabled, planeCheckMs, setMode]);
}
