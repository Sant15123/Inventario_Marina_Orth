import { useState, useEffect, useCallback } from 'react';
import inventoryApi from '../services/inventoryApi';
import {
  PROYECTOS_STEAM_OFICIALES,
  formatProyectoLabel,
  normalizeProyectoNombre,
} from '../constants/proyectos';

/**
 * Hook centralizado para consumir los Proyectos STEAM oficiales de SIGA-FMO.
 * Fuente única de verdad desde backend/Supabase (sin caché en localStorage).
 */
export function useProyectos() {
  const [proyectos, setProyectos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchProyectos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await inventoryApi.getProyectos();
      if (Array.isArray(data) && data.length > 0) {
        // Ordenar alfabéticamente por nombre
        const ordenados = [...data].sort((a, b) => {
          const nomA = (a.nombre || a.name || '').toLowerCase();
          const nomB = (b.nombre || b.name || '').toLowerCase();
          return nomA.localeCompare(nomB, 'es');
        });
        setProyectos(ordenados);
      } else {
        setProyectos(PROYECTOS_STEAM_OFICIALES);
      }
    } catch (err) {
      console.warn('Fallo al obtener proyectos de la API:', err);
      setError(err);
      setProyectos((prev) => (prev && prev.length > 0 ? prev : PROYECTOS_STEAM_OFICIALES));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProyectos();
  }, [fetchProyectos]);

  return {
    proyectos,
    loading,
    error,
    refetch: fetchProyectos,
    formatLabel: formatProyectoLabel,
    canonicalName: normalizeProyectoNombre,
  };
}

export default useProyectos;
