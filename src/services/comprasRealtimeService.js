import { API_BASE, getAuthToken } from './inventoryApi';
import supabase from './supabase';
import { validateActiveSession } from './sessionManager';

const eventListeners = new Set();
const statusListeners = new Set();

let activeAbortController = null;
let reconnectTimer = null;
let fallbackPollingTimer = null;
let reconnectAttempt = 0;
let consecutiveFailures = 0;
const MAX_SSE_FAILURES = 3;
const FALLBACK_POLL_MS = 30000;
let hasConnectedBefore = false;
let sseConnected = false;
let broadcastConnected = false;
let supabaseBroadcastChannel = null;
let localBroadcastChannel = null;
let isRunning = false;

const notifyStatus = () => {
  const connected = sseConnected || broadcastConnected;
  statusListeners.forEach((cb) => {
    try {
      cb(connected);
    } catch {
      // Ignore listener errors
    }
  });
};

const notifyEvent = (payload) => {
  eventListeners.forEach((cb) => {
    try {
      cb(payload);
    } catch {
      // Ignore listener errors
    }
  });
};

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

const stopFallbackPolling = () => {
  if (fallbackPollingTimer) {
    clearInterval(fallbackPollingTimer);
    fallbackPollingTimer = null;
  }
};

const startFallbackPolling = () => {
  if (fallbackPollingTimer || !isRunning || eventListeners.size === 0) return;
  fallbackPollingTimer = setInterval(() => {
    if (!isRunning || eventListeners.size === 0) {
      stopFallbackPolling();
      return;
    }
    notifyEvent({
      type: 'compras_change',
      action: 'poll',
      timestamp: new Date().toISOString(),
    });
  }, FALLBACK_POLL_MS);
};

const startSupabaseBroadcast = () => {
  if (supabaseBroadcastChannel || !supabase) return;
  try {
    supabaseBroadcastChannel = supabase
      .channel('siga-compras-realtime')
      .on('broadcast', { event: 'compras_change' }, ({ payload }) => {
        notifyEvent(payload || { type: 'compras_change', action: 'broadcast', timestamp: new Date().toISOString() });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          broadcastConnected = true;
          notifyStatus();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          broadcastConnected = false;
          notifyStatus();
        }
      });
  } catch {
    broadcastConnected = false;
  }
};

const stopSupabaseBroadcast = () => {
  if (supabaseBroadcastChannel && supabase) {
    try {
      supabase.removeChannel(supabaseBroadcastChannel);
    } catch {
      // Ignore cleanup errors
    }
  }
  supabaseBroadcastChannel = null;
  broadcastConnected = false;
};

const startLocalTabChannel = () => {
  if (localBroadcastChannel || typeof BroadcastChannel === 'undefined') return;
  try {
    localBroadcastChannel = new BroadcastChannel('siga_compras_sync');
    localBroadcastChannel.onmessage = (event) => {
      if (event?.data) {
        notifyEvent(event.data);
      }
    };
  } catch {
    localBroadcastChannel = null;
  }
};

const stopLocalTabChannel = () => {
  if (localBroadcastChannel) {
    try {
      localBroadcastChannel.close();
    } catch {
      // Ignore cleanup errors
    }
    localBroadcastChannel = null;
  }
};

export const broadcastLocalComprasTabSync = (payload = {}) => {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel('siga_compras_sync');
    ch.postMessage({
      type: 'compras_change',
      action: payload.action || 'updated',
      id: payload.id || null,
      timestamp: new Date().toISOString(),
    });
    ch.close();
  } catch {
    // Ignore BroadcastChannel errors
  }
};

const scheduleReconnect = () => {
  if (!isRunning || eventListeners.size === 0) return;
  if (consecutiveFailures >= MAX_SSE_FAILURES) {
    clearReconnectTimer();
    startFallbackPolling();
    return;
  }
  clearReconnectTimer();
  const delay = Math.min(15000, 2000 * Math.pow(1.6, reconnectAttempt));
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    if (isRunning && eventListeners.size > 0) {
      connectSseStream();
    }
  }, delay);
};

async function connectSseStream() {
  if (!isRunning || eventListeners.size === 0) return;

  const token = getAuthToken();
  const sessionStatus = validateActiveSession();
  if (!token || !sessionStatus?.isValid) {
    sseConnected = false;
    notifyStatus();
    return;
  }

  if (activeAbortController) {
    activeAbortController.abort();
  }
  const controller = new AbortController();
  activeAbortController = controller;

  try {
    const response = await fetch(`${API_BASE}/solicitudes-compra/events`, {
      method: 'GET',
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      sseConnected = false;
      notifyStatus();
      return;
    }

    if (response.status === 404) {
      consecutiveFailures = MAX_SSE_FAILURES;
      sseConnected = false;
      notifyStatus();
      startFallbackPolling();
      return;
    }

    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status} al abrir stream de compras`);
    }

    const wasReconnect = hasConnectedBefore;
    hasConnectedBefore = true;
    reconnectAttempt = 0;
    consecutiveFailures = 0;
    stopFallbackPolling();
    sseConnected = true;
    notifyStatus();

    if (wasReconnect) {
      notifyEvent({
        type: 'compras_change',
        action: 'reconnected',
        timestamp: new Date().toISOString(),
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (isRunning && !controller.signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let boundary = buffer.indexOf('\n\n');

      while (boundary !== -1) {
        const rawBlock = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        if (rawBlock.trim() && !rawBlock.trimStart().startsWith(':')) {
          let eventName = 'message';
          const dataLines = [];

          for (const line of rawBlock.split('\n')) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          }

          if (eventName === 'compras_change' && dataLines.length > 0) {
            const rawJson = dataLines.join('\n');
            try {
              const parsed = JSON.parse(rawJson);
              notifyEvent(parsed);
            } catch {
              notifyEvent({ type: 'compras_change', action: 'updated', timestamp: new Date().toISOString() });
            }
          }
        }

        boundary = buffer.indexOf('\n\n');
      }
    }

    if (isRunning && !controller.signal.aborted) {
      sseConnected = false;
      notifyStatus();
      scheduleReconnect();
    }
  } catch (err) {
    if (controller.signal.aborted) return;
    consecutiveFailures += 1;
    sseConnected = false;
    notifyStatus();
    if (import.meta.env.DEV) {
      console.warn('[comprasRealtimeService] Canal SSE de compras interrumpido:', err?.message);
    }
    scheduleReconnect();
  }
}

const ensureStarted = () => {
  if (isRunning) return;
  isRunning = true;
  consecutiveFailures = 0;
  reconnectAttempt = 0;
  startSupabaseBroadcast();
  startLocalTabChannel();
  connectSseStream();
};

const stopIfIdle = () => {
  if (eventListeners.size > 0 || statusListeners.size > 0) return;
  isRunning = false;
  clearReconnectTimer();
  stopFallbackPolling();
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  sseConnected = false;
  stopSupabaseBroadcast();
  stopLocalTabChannel();
};

export const getComprasRealtimeConnected = () => sseConnected || broadcastConnected;

/**
 * Suscribe un componente al canal en tiempo real de Gestión de Compras.
 * Comparte una única conexión SSE autenticada y canal Broadcast por pestaña.
 */
export function subscribeComprasRealtime({ onEvent, onStatusChange } = {}) {
  if (typeof onEvent === 'function') {
    eventListeners.add(onEvent);
  }
  if (typeof onStatusChange === 'function') {
    statusListeners.add(onStatusChange);
    try {
      onStatusChange(getComprasRealtimeConnected());
    } catch {
      // Ignore initial status callback error
    }
  }

  ensureStarted();

  return () => {
    if (typeof onEvent === 'function') {
      eventListeners.delete(onEvent);
    }
    if (typeof onStatusChange === 'function') {
      statusListeners.delete(onStatusChange);
    }
    stopIfIdle();
  };
}
