import { createClient } from '@supabase/supabase-js';
import { validateActiveSession, forceLogout, recordActivity } from './sessionManager';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://maaggiefwtdtwhzmazau.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hYWdnaWVmd3RkdHdoem1hemF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE2MDAwMDAwMDAsImV4cCI6MTkwMDAwMDAwMH0.signature';

/**
 * Interceptor global de fetch para peticiones Supabase
 * - Bloquea modificaciones si la sesión está caducada
 * - Intercepta respuestas 401 y errores de JWT expirado (PGRST301)
 */
const customSupabaseFetch = async (url, options = {}) => {
  const method = (options?.method || 'GET').toUpperCase();
  const isModifying = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  // 1. Bloqueo inmediato de mutaciones si la sesión caducó
  if (isModifying) {
    const sessionCheck = validateActiveSession();
    if (!sessionCheck.isValid) {
      forceLogout(sessionCheck.message);
      throw new Error(`Operación bloqueada (${method}): Sesión caducada por inactividad o token vencido.`);
    }
  }

  // Reiniciar contador de inactividad al realizar peticiones autenticadas
  try {
    if (typeof window !== 'undefined' && localStorage.getItem('siga_token')) {
      recordActivity(false);
    }
  } catch (_) {}

  const res = await fetch(url, options);

  // Sin sesión de SIGA (p. ej. ficha pública del QR) un 401 no debe redirigir al login
  let haySesion = false;
  try {
    haySesion = typeof window !== 'undefined' && Boolean(localStorage.getItem('siga_token'));
  } catch (_) {}
  if (!haySesion) return res;

  // 2. Interceptar respuesta 401 Unauthorized
  if (res.status === 401) {
    forceLogout('Tu sesión ha expirado en la base de datos (401 Unauthorized). Inicia sesión nuevamente.');
    return res;
  }

  // 3. Interceptar errores de token expirado en respuestas fallidas (ej. PGRST301)
  if (!res.ok) {
    try {
      const clone = res.clone();
      const text = await clone.text().catch(() => '');
      if (
        text.includes('PGRST301') ||
        text.toLowerCase().includes('jwt expired') ||
        text.toLowerCase().includes('token is expired') ||
        text.toLowerCase().includes('invalid claim')
      ) {
        forceLogout('Tu sesión ha expirado en la base de datos (JWT vencido). Inicia sesión nuevamente.');
      }
    } catch (_) {}
  }

  return res;
};

/**
 * Cliente frontend de Supabase para consultas directas y suscripciones Realtime
 * a la base de datos institucional.
 */
// Token de Supabase emitido por el backend al iniciar sesión (role = authenticated).
// Sin él, Supabase trata la petición como anónima y las reglas RLS la bloquean.
export const SUPABASE_TOKEN_KEY = 'siga_supabase_token';

const getSupabaseAccessToken = async () => {
  try {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(SUPABASE_TOKEN_KEY) || null;
  } catch (_) {
    return null;
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  // La sesión la maneja el backend de SIGA; Supabase recibe su token en cada petición (REST, Storage y Realtime)
  accessToken: getSupabaseAccessToken,
  global: {
    fetch: customSupabaseFetch,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

export default supabase;
