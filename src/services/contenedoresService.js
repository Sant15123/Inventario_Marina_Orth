import { API_BASE, getAuthToken } from './inventoryApi';
import {
  parseUbicacionEstante,
  normalizeUbicacionEstante,
  needsUbicacionNormalization,
  sortContenedoresNatural,
  MAX_LOTE_CONTENEDORES,
} from '../utils/ubicacionEstante';

async function contenedoresRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(json?.message || json?.error || `Error HTTP ${res.status}`);
    err.status = res.status;
    if (json?.code) err.code = json.code;
    err.response = { data: json, status: res.status };
    throw err;
  }
  return json;
}

const buildContenedorPayload = (raw = {}) => {
  const codigo = normalizeUbicacionEstante(raw.codigo || raw.ubicacion_estante || '');
  const parsed = parseUbicacionEstante(codigo);
  return {
    codigo,
    estante: parsed?.estante || (raw.estante ? String(raw.estante).trim().toUpperCase() : null),
    fila: parsed?.fila ?? (raw.fila !== undefined && raw.fila !== null && raw.fila !== '' ? parseInt(raw.fila, 10) || null : null),
    columna: parsed?.columna ?? (raw.columna !== undefined && raw.columna !== null && raw.columna !== '' ? parseInt(raw.columna, 10) || null : null),
    caja: parsed?.caja ?? (raw.caja !== undefined && raw.caja !== null && raw.caja !== '' ? parseInt(raw.caja, 10) || null : null),
    etiqueta: raw.etiqueta !== undefined && raw.etiqueta !== null ? (String(raw.etiqueta).trim() || null) : null,
    sede: String(raw.sede || 'Medellín').trim() || 'Medellín',
  };
};

const shouldStopFallback = (err) => {
  const status = Number(err?.status || err?.response?.status || 0);
  const code = String(err?.code || err?.response?.data?.code || '').trim();
  return status === 409 || status === 401 || status === 403 || code === 'DUPLICATE_CONTAINER' || code === 'RLS_BLOCKED';
};

export async function getContenedores({ signal } = {}) {
  try {
    const json = await contenedoresRequest('/contenedores', { signal });
    const rows = Array.isArray(json?.data) ? json.data : (Array.isArray(json) ? json : []);
    return [...rows].sort(sortContenedoresNatural);
  } catch (apiErr) {
    if (signal?.aborted || apiErr?.name === 'AbortError') throw apiErr;
    console.warn('Aviso GET /contenedores Express, intentando Supabase directo:', apiErr?.message);
  }

  try {
    const { supabase } = await import('./supabase');
    if (supabase) {
      const PAGE_SIZE = 1000;
      const all = [];
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from('contenedores_estante')
          .select('*')
          .range(from, from + PAGE_SIZE - 1);
        if (error) {
          console.warn('Aviso SELECT contenedores_estante Supabase:', error.message);
          return [];
        }
        const batch = Array.isArray(data) ? data : [];
        all.push(...batch);
        if (batch.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }
      return [...all].sort(sortContenedoresNatural);
    }
  } catch (_) {}

  return [];
}

export async function createContenedor(payload = {}) {
  const record = buildContenedorPayload(payload);
  if (!record.codigo) {
    throw new Error('El código del contenedor es obligatorio.');
  }

  try {
    const json = await contenedoresRequest('/contenedores', {
      method: 'POST',
      body: JSON.stringify(record),
    });
    return json?.data ?? json;
  } catch (apiErr) {
    if (shouldStopFallback(apiErr)) throw apiErr;
    console.warn('Aviso POST /contenedores Express, intentando Supabase directo:', apiErr?.message);
  }

  const { supabase } = await import('./supabase');
  if (!supabase) {
    throw new Error('No fue posible conectar con la base de datos para crear el contenedor.');
  }

  const { data: existing } = await supabase
    .from('contenedores_estante')
    .select('id')
    .ilike('codigo', record.codigo)
    .limit(1);
  if (Array.isArray(existing) && existing.length > 0) {
    const dupErr = new Error(`El contenedor "${record.codigo}" ya existe en el catálogo.`);
    dupErr.status = 409;
    dupErr.code = 'DUPLICATE_CONTAINER';
    throw dupErr;
  }

  const { data, error } = await supabase
    .from('contenedores_estante')
    .insert([record])
    .select()
    .single();
  if (error) {
    if (String(error.code) === '23505') {
      const dupErr = new Error(`El contenedor "${record.codigo}" ya existe en el catálogo.`);
      dupErr.status = 409;
      dupErr.code = 'DUPLICATE_CONTAINER';
      throw dupErr;
    }
    throw new Error(error.message || 'No se pudo crear el contenedor.');
  }
  return data;
}

export async function createContenedoresLote(contenedores = []) {
  const rawList = Array.isArray(contenedores) ? contenedores : [];
  if (rawList.length === 0) {
    throw new Error('No hay contenedores para generar en lote.');
  }
  if (rawList.length > MAX_LOTE_CONTENEDORES) {
    throw new Error(`Máximo ${MAX_LOTE_CONTENEDORES} contenedores por operación en lote.`);
  }

  const deduped = new Map();
  for (const item of rawList) {
    const rec = buildContenedorPayload(item);
    if (!rec.codigo) continue;
    const key = rec.codigo.toLowerCase();
    if (!deduped.has(key)) deduped.set(key, rec);
  }
  const records = Array.from(deduped.values());

  try {
    const json = await contenedoresRequest('/contenedores/lote', {
      method: 'POST',
      body: JSON.stringify({ contenedores: records }),
    });
    return {
      createdCount: Number(json?.createdCount ?? 0),
      skippedCount: Number(json?.skippedCount ?? 0),
      created: Array.isArray(json?.created) ? json.created : [],
    };
  } catch (apiErr) {
    if (shouldStopFallback(apiErr) || apiErr?.status === 400) throw apiErr;
    console.warn('Aviso POST /contenedores/lote Express, intentando Supabase directo:', apiErr?.message);
  }

  const { supabase } = await import('./supabase');
  if (!supabase) {
    throw new Error('No fue posible conectar con la base de datos para generar contenedores en lote.');
  }

  const { data: insertedRows, error } = await supabase
    .from('contenedores_estante')
    .upsert(records, { onConflict: 'codigo', ignoreDuplicates: true })
    .select();
  if (error) {
    throw new Error(error.message || 'No se pudo generar el lote de contenedores.');
  }

  const created = [...(Array.isArray(insertedRows) ? insertedRows : [])].sort(sortContenedoresNatural);
  const createdCount = created.length;
  const skippedCount = Math.max(0, records.length - createdCount);
  return { createdCount, skippedCount, created };
}

export async function updateContenedor(id, updates = {}) {
  const targetId = String(id ?? '').trim();
  if (!targetId) throw new Error('Identificador del contenedor requerido.');

  const patch = {};
  if (updates.codigo !== undefined) {
    const normalized = normalizeUbicacionEstante(updates.codigo);
    if (!normalized) throw new Error('El código del contenedor no puede estar vacío.');
    const parsed = parseUbicacionEstante(normalized);
    patch.codigo = normalized;
    patch.estante = parsed?.estante ?? null;
    patch.fila = parsed?.fila ?? null;
    patch.columna = parsed?.columna ?? null;
    patch.caja = parsed?.caja ?? null;
  }
  if (updates.etiqueta !== undefined) {
    patch.etiqueta = String(updates.etiqueta || '').trim() || null;
  }
  if (updates.sede !== undefined) {
    patch.sede = String(updates.sede || 'Medellín').trim() || 'Medellín';
  }

  try {
    const json = await contenedoresRequest(`/contenedores/${encodeURIComponent(targetId)}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return json?.data ?? json;
  } catch (apiErr) {
    if (shouldStopFallback(apiErr)) throw apiErr;
    console.warn('Aviso PUT /contenedores Express, intentando Supabase directo:', apiErr?.message);
  }

  const { supabase } = await import('./supabase');
  if (!supabase) throw new Error('No fue posible conectar con la base de datos.');

  const { data, error } = await supabase
    .from('contenedores_estante')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', targetId)
    .select();
  if (error) {
    if (String(error.code) === '23505') {
      const dupErr = new Error('Ya existe otro contenedor con ese código.');
      dupErr.status = 409;
      dupErr.code = 'DUPLICATE_CONTAINER';
      throw dupErr;
    }
    throw new Error(error.message || 'No se pudo actualizar el contenedor.');
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('No se actualizó el contenedor en Supabase (0 filas afectadas).');
  }
  return data[0];
}

export async function deleteContenedor(id) {
  const targetId = String(id ?? '').trim();
  if (!targetId) throw new Error('Identificador del contenedor requerido.');

  try {
    const json = await contenedoresRequest(`/contenedores/${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
    });
    if (Object.prototype.hasOwnProperty.call(json || {}, 'deletedCount') && Number(json.deletedCount) <= 0) {
      throw new Error('No se eliminó el contenedor (0 registros afectados).');
    }
    return { ok: true, id: targetId };
  } catch (apiErr) {
    if (shouldStopFallback(apiErr) || apiErr?.status === 404) throw apiErr;
    console.warn('Aviso DELETE /contenedores Express, intentando Supabase directo:', apiErr?.message);
  }

  const { supabase } = await import('./supabase');
  if (!supabase) throw new Error('No fue posible conectar con la base de datos.');

  const { data, error } = await supabase
    .from('contenedores_estante')
    .delete()
    .eq('id', targetId)
    .select();
  if (error) {
    throw new Error(error.message || 'No se pudo eliminar el contenedor.');
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('No se eliminó el contenedor en Supabase (0 filas afectadas o bloqueado por RLS).');
  }
  return { ok: true, id: targetId };
}

/**
 * Normaliza en lote todas las ubicaciones de inventario que tengan espacios mal puestos (ej. "D3 - 4.3" -> "D3-4.3").
 */
export async function normalizarUbicacionesInventario() {
  try {
    const json = await contenedoresRequest('/contenedores/normalizar-inventario', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return {
      updatedCount: Number(json?.updatedCount ?? 0),
      failedCount: Number(json?.failedCount ?? 0),
    };
  } catch (apiErr) {
    console.warn('Aviso POST /contenedores/normalizar-inventario Express, intentando Supabase directo:', apiErr?.message);
  }

  const { supabase } = await import('./supabase');
  if (!supabase) {
    throw new Error('No fue posible conectar con la base de datos para normalizar ubicaciones.');
  }

  const configs = [
    { table: 'consumibles', pk: 'id', field: 'ubicacion_estante' },
    { table: 'papeleria', pk: 'id', field: 'ubicacion_estante' },
    { table: 'activos', pk: 'id', field: 'ubicacion_estante' },
    { table: 'equipos_electronica', pk: 'id', field: 'ubicacion' },
    { table: 'mobiliario', pk: 'id', field: 'ubicacion_especifica' },
  ];

  let updatedCount = 0;
  let failedCount = 0;

  for (const cfg of configs) {
    const { data, error } = await supabase.from(cfg.table).select(`${cfg.pk}, ${cfg.field}`);
    if (error || !Array.isArray(data)) {
      failedCount += 1;
      continue;
    }

    for (const row of data) {
      const currentVal = row?.[cfg.field];
      if (!needsUbicacionNormalization(currentVal)) continue;
      const normalizedVal = normalizeUbicacionEstante(currentVal);
      if (!normalizedVal || normalizedVal === currentVal) continue;

      const { error: updErr } = await supabase
        .from(cfg.table)
        .update({ [cfg.field]: normalizedVal })
        .eq(cfg.pk, row[cfg.pk]);
      if (updErr) failedCount += 1;
      else updatedCount += 1;
    }
  }

  return { updatedCount, failedCount };
}
