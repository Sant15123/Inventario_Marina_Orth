// Configuración dinámica y tolerante a fallos para la URL base de la API
import {
  registrarAuditoria,
  registrarHistorialServidor,
  buildChangeSummary,
  CAMPOS_CONFIG_ELECTRONICA,
  CAMPOS_CONFIG_MOBILIARIO,
} from './historyAuditService';
import { validateActiveSession, forceLogout, recordActivity } from './sessionManager';
import {
  MODULE_CODE_DEFAULTS,
  extractCodePrefixAndPadding,
  computeNextAvailableCodeFromList,
  isDuplicateKeyPgError,
  isDuplicateSerialPgError,
} from '../utils/codeSequenceUtils';
import { normalizeUbicacionEstante } from '../utils/ubicacionEstante';

export const getBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    let url = import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
    return url.endsWith('/api') ? url : `${url}/api`;
  }
  // Si estamos en producción (Vercel o HTTPS) usar el backend en Render
  if (typeof window !== 'undefined' && window.location) {
    const isVercel = window.location.hostname.includes('vercel.app');
    const isHttps = window.location.protocol === 'https:';
    if (isVercel || isHttps) {
      return 'https://inventario-marina-back.onrender.com/api';
    }
    const hostname = window.location.hostname || 'localhost';
    return `http://${hostname}:3000/api`;
  }
  return 'http://localhost:3000/api';
};

export const API_BASE = getBaseUrl();
export const API_BASE_URL = API_BASE.replace(/\/api\/?$/, '');

export const MOBILIARIO_COLUMNS = [
  'placa',
  'nombre',
  'categoria',
  'sede',
  'ubicacion_especifica',
  'material',
  'color',
  'dimensiones',
  'estado_conservacion',
  'cantidad',
  'fecha_adquisicion',
  'proveedor_origen',
  'descripcion',
  'observaciones',
  'en_contabilidad',
  'imagen_url',
];

export const ELECTRONICA_COLUMNS = [
  'placa',
  'nombre',
  'subcategoria',
  'marca',
  'modelo',
  'serial',
  'cantidad',
  'condicion',
  'estado',
  'area_asignada',
  'sede',
  'ubicacion',
  'responsable',
  'fecha_adquisicion',
  'valor_estimado',
  'descripcion',
  'observaciones',
  'imagen_url',
];

export const CONSUMIBLES_COLUMNS = [
  'id',
  'material',
  'categoria',
  'disponible',
  'minimo',
  'ubicacion',
  'descripcion',
  'caracteristicas',
  'estado',
  'condicion',
  'observaciones',
  'valor_compra',
  'fecha_compra',
  'fecha_vencimiento_garantia',
  'area',
  'ubicacion_estante',
  'tipo_inventario',
  'imagen_url',
];

export const PAPELERIA_COLUMNS = [
  'id',
  'material',
  'categoria',
  'descripcion',
  'caracteristicas',
  'disponible',
  'minimo',
  'sede',
  'ubicacion',
  'ubicacion_estante',
  'estado',
  'condicion',
  'observaciones',
  'valor_compra',
  'fecha_compra',
  'fecha_vencimiento_garantia',
  'area',
  'area_asignada',
  'responsable',
  'subtipo',
  'tipo_inventario',
  'imagen_url',
];

export const ACTIVOS_COLUMNS = [
  'placa',
  'nombre',
  'marca',
  'modelo',
  'serial',
  'categoria',
  'condicion',
  'estado',
  'area',
  'area_asignada',
  'sede',
  'ubicacion',
  'ubicacion_estante',
  'responsable',
  'custodio',
  'fecha_devolucion',
  'proveedor',
  'valor_compra',
  'valor_total',
  'fecha_compra',
  'fecha_adquisicion',
  'fecha_vencimiento_garantia',
  'descripcion',
  'observaciones',
  'claves_otros',
  'en_contabilidad',
  'imagen_url',
];

export function isForeignKeyError(error) {
  if (!error) return false;
  const code = String(error.code || error?.response?.data?.code || '').trim();
  const status = Number(error.status || error?.response?.status || 0);
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
  return code === '23503' || status === 409 || text.includes('23503') || text.includes('foreign key');
}

export function buildDeleteErrorMessage(error, entityLabel = 'ítem') {
  if (!error) return `No se pudo eliminar este ${entityLabel}.`;
  const backendMsg = String(error?.response?.data?.message || '').trim();
  if (backendMsg && (backendMsg.toLowerCase().includes('23503') || backendMsg.toLowerCase().includes('no se puede eliminar'))) {
    return backendMsg;
  }
  const rawMsg = String(error.message || '').trim();
  if (rawMsg.toLowerCase().includes('no se puede eliminar') && rawMsg.toLowerCase().includes('23503')) {
    return rawMsg;
  }
  if (isForeignKeyError(error)) {
    const detailText = `${rawMsg} ${error.details || ''} ${error.hint || ''}`.toLowerCase();
    let dependencia = 'registros históricos o movimientos vinculados';
    if (detailText.includes('entregas_consumibles')) {
      dependencia = 'entregas de consumibles registradas';
    } else if (detailText.includes('remisiones_consumibles')) {
      dependencia = 'remisiones de entrega registradas';
    } else if (detailText.includes('items_solicitud')) {
      dependencia = 'solicitudes de inventario vinculadas';
    } else if (detailText.includes('prestamos')) {
      dependencia = 'préstamos registrados';
    }
    return `No se puede eliminar este ${entityLabel} porque tiene ${dependencia} en la base de datos (error de clave foránea 23503).`;
  }
  return rawMsg || `No se pudo eliminar este ${entityLabel}.`;
}

export function assertDeletedRows(data, error, refLabel = '', entityLabel = 'ítem') {
  if (error) {
    throw new Error(buildDeleteErrorMessage(error, entityLabel));
  }
  if (!Array.isArray(data) || data.length === 0) {
    const refTxt = refLabel ? ` (${refLabel})` : '';
    throw new Error(
      `No se eliminó el ${entityLabel}${refTxt} en Supabase (0 filas afectadas; verifica que exista o que la política RLS permita DELETE).`
    );
  }
  return data[0];
}

export function assertApiDeleteConfirmed(json, refLabel = '', entityLabel = 'ítem') {
  if (json && json.success === false) {
    const refTxt = refLabel ? ` (${refLabel})` : '';
    const err = new Error(json.message || `No se pudo confirmar la eliminación del ${entityLabel}${refTxt}.`);
    err.isDeleteUnconfirmed = true;
    throw err;
  }
  if (json && Object.prototype.hasOwnProperty.call(json, 'deletedCount') && Number(json.deletedCount) <= 0) {
    const refTxt = refLabel ? ` (${refLabel})` : '';
    const err = new Error(`El servidor reportó 0 registros eliminados para el ${entityLabel}${refTxt}.`);
    err.isDeleteUnconfirmed = true;
    throw err;
  }
  return json?.data ?? json;
}

const SEQUENCE_ENDPOINTS_BY_TABLE = {
  activos: '/activos/siguiente-placa',
  equipos_electronica: '/equipos-electronica/siguiente-placa',
  consumibles: '/consumibles/siguiente-codigo',
  papeleria: '/papeleria/siguiente-codigo',
  mobiliario: '/mobiliario/siguiente-placa',
};

const CODE_COLUMNS_BY_TABLE = {
  activos: 'placa',
  equipos_electronica: 'placa',
  consumibles: 'id',
  papeleria: 'id',
  mobiliario: 'placa',
};

export function isDuplicateCodeError(err) {
  if (!err) return false;
  const code = String(err.code || err?.response?.data?.code || '').trim();
  const status = Number(err.status || err?.response?.status || 0);
  if (code === 'DUPLICATE_SERIAL') return false;
  if (code === 'DUPLICATE_CODE' || (status === 409 && !isDuplicateSerialPgError(err))) return true;
  return isDuplicateKeyPgError(err) && !isDuplicateSerialPgError(err);
}

export function extractDuplicateCodeInfo(err) {
  if (!isDuplicateCodeError(err)) return null;
  const data = err?.response?.data || {};
  const existingCode = String(err.existingCode || data.existingCode || '').trim();
  const nextAvailableCode = String(err.nextAvailableCode || data.nextAvailableCode || '').trim();
  const message = String(err.message || data.message || '').trim();
  return {
    code: 'DUPLICATE_CODE',
    existingCode,
    nextAvailableCode,
    message: message || (existingCode ? `El código ${existingCode} ya fue asignado por otro usuario.` : 'El código ya existe.'),
  };
}

export function buildDuplicateCodeError({ existingCode, nextAvailableCode, message }) {
  const cleanExisting = String(existingCode || '').trim();
  const cleanNext = String(nextAvailableCode || '').trim();
  const finalMsg =
    message ||
    (cleanExisting
      ? `El código ${cleanExisting} ya fue asignado por otro usuario.`
      : 'El código ingresado ya fue asignado por otro usuario.');
  const err = new Error(finalMsg);
  err.status = 409;
  err.code = 'DUPLICATE_CODE';
  err.existingCode = cleanExisting;
  err.nextAvailableCode = cleanNext;
  err.response = {
    status: 409,
    data: {
      success: false,
      code: 'DUPLICATE_CODE',
      existingCode: cleanExisting,
      nextAvailableCode: cleanNext,
      message: finalMsg,
    },
  };
  return err;
}

/**
 * Consulta directamente en Supabase / Express (sin caché del frontend) los códigos actuales
 * y calcula el siguiente código libre respetando prefijo, relleno de ceros y orden numérico natural.
 */
export async function getNextAvailableCode(tabla, columnaCodigo, prefijo = '', { minPadding, existingCode } = {}) {
  const safeColumn = CODE_COLUMNS_BY_TABLE[tabla] || columnaCodigo;
  const defaults = MODULE_CODE_DEFAULTS[tabla] || { prefix: '', minPadding: 4 };
  const parsed = extractCodePrefixAndPadding(
    existingCode || '',
    prefijo || defaults.prefix,
    minPadding ?? defaults.minPadding
  );
  const resolvedPrefix = (prefijo !== undefined && prefijo !== null && String(prefijo) !== '')
    ? String(prefijo)
    : parsed.prefix;
  const resolvedPadding = Number(minPadding ?? parsed.padding ?? defaults.minPadding) || 4;

  // 1. Priorizar lectura directa y fresca desde Supabase (evita caché viejo del frontend)
  try {
    const { supabase } = await import('./supabase');
    if (supabase) {
      const PAGE_SIZE = 1000;
      const codes = [];
      let from = 0;
      let queryFailed = false;
      while (true) {
        const { data, error } = await supabase
          .from(tabla)
          .select(safeColumn)
          .range(from, from + PAGE_SIZE - 1);
        if (error) {
          queryFailed = true;
          break;
        }
        const rows = Array.isArray(data) ? data : [];
        for (const row of rows) {
          if (row && row[safeColumn] !== undefined && row[safeColumn] !== null) {
            codes.push(String(row[safeColumn]).trim());
          }
        }
        if (rows.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }
      if (!queryFailed) {
        return computeNextAvailableCodeFromList(codes, resolvedPrefix, {
          minPadding: resolvedPadding,
          extraOccupied: existingCode ? [existingCode] : [],
        });
      }
    }
  } catch (_) {
    // Continuar hacia endpoint Express si el cliente directo de Supabase no está disponible
  }

  // 2. Fallback al endpoint dedicado del servidor Express (con cache: 'no-store')
  const endpoint = SEQUENCE_ENDPOINTS_BY_TABLE[tabla];
  if (endpoint) {
    try {
      const qs = resolvedPrefix ? `?prefix=${encodeURIComponent(resolvedPrefix)}` : '';
      const json = await request(`${endpoint}${qs}`);
      const d = json?.data !== undefined ? json.data : json;
      const apiCode = String(d?.code || d?.placa || d?.id || '').trim();
      if (apiCode && (!existingCode || apiCode.toLowerCase() !== String(existingCode).trim().toLowerCase())) {
        return apiCode;
      }
    } catch (_) {
      // Fallback determinístico si tampoco hay backend
    }
  }

  return computeNextAvailableCodeFromList([], resolvedPrefix, {
    minPadding: resolvedPadding,
    extraOccupied: existingCode ? [existingCode] : [],
  });
}

async function resolveDuplicateOnSupabaseInsert({
  tabla,
  columnaCodigo,
  error,
  submittedCode,
  apiErr,
  allowSerialCheck = false,
}) {
  if (allowSerialCheck && isDuplicateSerialPgError(error)) {
    const serialErr = new Error('Ya existe un equipo tecnológico registrado con ese número de serial.');
    serialErr.status = 409;
    serialErr.code = 'DUPLICATE_SERIAL';
    serialErr.response = { status: 409, data: { code: 'DUPLICATE_SERIAL', message: serialErr.message } };
    throw serialErr;
  }

  if (isDuplicateKeyPgError(error)) {
    const defaults = MODULE_CODE_DEFAULTS[tabla] || { prefix: '', minPadding: 4 };
    const parsed = extractCodePrefixAndPadding(submittedCode, defaults.prefix, defaults.minPadding);
    const nextAvailableCode = await getNextAvailableCode(tabla, columnaCodigo, parsed.prefix, {
      minPadding: Math.max(defaults.minPadding, parsed.padding),
      existingCode: submittedCode,
    });
    throw buildDuplicateCodeError({
      existingCode: submittedCode,
      nextAvailableCode,
    });
  }

  throw new Error(error?.message || apiErr?.message || 'No fue posible guardar el registro.');
}

function rethrowConfirmedApiConflict(apiErr) {
  const errCode = String(apiErr?.code || apiErr?.response?.data?.code || '').trim();
  if (
    isDuplicateCodeError(apiErr) ||
    errCode === 'DUPLICATE_SERIAL' ||
    apiErr?.status === 401 ||
    apiErr?.status === 403
  ) {
    throw apiErr;
  }
}

export async function supabaseWriteSafe(supabaseClient, table, mode, payload, applyMatch = null) {
  if (!supabaseClient || !payload || typeof payload !== 'object') {
    return { data: null, error: null };
  }
  const working = { ...payload };
  let lastError = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (Object.keys(working).length === 0) {
      return { data: null, error: lastError };
    }
    let res;
    if (mode === 'insert') {
      res = await supabaseClient.from(table).insert([working]).select().single();
    } else {
      const baseQuery = supabaseClient.from(table).update(working);
      const matched = typeof applyMatch === 'function' ? applyMatch(baseQuery) : baseQuery;
      res = await matched.select();
    }
    if (!res?.error) {
      return { data: res?.data ?? null, error: null };
    }
    lastError = res.error;
    const msg = String(res.error.message || '');
    const isMissingCol =
      res.error.code === 'PGRST204' ||
      /could not find the ['"]?([a-zA-Z0-9_]+)['"]? column/i.test(msg);
    if (!isMissingCol) {
      return { data: null, error: res.error };
    }
    const match =
      msg.match(/['"]([a-zA-Z0-9_]+)['"]\s+column/i) ||
      msg.match(/column\s+['"]?([a-zA-Z0-9_]+)['"]?/i);
    const missingCol = match?.[1];
    if (!missingCol || !(missingCol in working)) {
      return { data: null, error: res.error };
    }
    delete working[missingCol];
  }
  return { data: null, error: lastError };
}

export function pickActivoPayload(data = {}) {
  const out = {};
  for (const col of ACTIVOS_COLUMNS) {
    if (Object.prototype.hasOwnProperty.call(data, col) && data[col] !== undefined) {
      out[col] = data[col];
    }
  }
  if (out.ubicacion_estante !== undefined && out.ubicacion_estante !== null && out.ubicacion_estante !== '') {
    out.ubicacion_estante = normalizeUbicacionEstante(out.ubicacion_estante);
  }
  if (out.ubicacion !== undefined && out.ubicacion !== null && out.ubicacion !== '') {
    out.ubicacion = normalizeUbicacionEstante(out.ubicacion);
  }
  if (out.fecha_compra === '') out.fecha_compra = null;
  if (out.fecha_adquisicion === '') out.fecha_adquisicion = null;
  if (out.fecha_vencimiento_garantia === '') out.fecha_vencimiento_garantia = null;
  if (out.fecha_devolucion === '') out.fecha_devolucion = null;
  return out;
}

export function pickMobiliarioPayload(data = {}, withDefaults = false) {
  const rawUbiMob = data.ubicacion_especifica ?? data.ubicacion_estante ?? data.espacio ?? data.ubicacion;
  const mapped = {
    placa: data.placa ?? data.codigo ?? data.id_referencia,
    nombre: data.nombre ?? data.elemento ?? data.material ?? data.name,
    categoria: data.categoria ?? data.subcategoria,
    sede: data.sede ?? data.ubicacion_fisica,
    ubicacion_especifica: rawUbiMob !== undefined && rawUbiMob !== null && rawUbiMob !== '' ? normalizeUbicacionEstante(rawUbiMob) : rawUbiMob,
    material: data.material ?? data.material_fabricacion,
    color: data.color,
    dimensiones: data.dimensiones,
    estado_conservacion: data.estado_conservacion ?? data.condicion_fisica ?? data.condicion ?? data.estado,
    cantidad: data.cantidad !== undefined ? Math.max(1, parseInt(data.cantidad, 10) || 1) : (data.disponible !== undefined ? Math.max(1, parseInt(data.disponible, 10) || 1) : (withDefaults ? 1 : undefined)),
    fecha_adquisicion: data.fecha_adquisicion === '' ? null : data.fecha_adquisicion,
    proveedor_origen: data.proveedor_origen ?? data.proveedor ?? data.origen,
    descripcion: data.descripcion ?? data.description ?? data.observaciones,
    observaciones: data.observaciones,
    en_contabilidad: data.en_contabilidad !== undefined ? Boolean(data.en_contabilidad) : (withDefaults ? false : undefined),
    imagen_url: data.imagen_url,
  };
  if (withDefaults) {
    mapped.categoria = mapped.categoria || 'Mobiliario';
    mapped.sede = mapped.sede || 'Medellín';
    mapped.estado_conservacion = mapped.estado_conservacion || 'Bueno';
  }
  const out = {};
  for (const col of MOBILIARIO_COLUMNS) {
    if (mapped[col] !== undefined) out[col] = mapped[col];
  }
  return out;
}

export function pickElectronicaPayload(data = {}, withDefaults = false) {
  const mapped = {
    placa: data.placa,
    nombre: data.nombre,
    subcategoria: data.subcategoria,
    marca: data.marca,
    modelo: data.modelo,
    serial: data.serial,
    cantidad: data.cantidad !== undefined && data.cantidad !== null && data.cantidad !== ''
      ? Math.max(0, Number.isFinite(parseInt(data.cantidad, 10)) ? parseInt(data.cantidad, 10) : 1)
      : (withDefaults ? 1 : undefined),
    condicion: data.condicion,
    estado: data.estado,
    area_asignada: data.area_asignada ?? data.area,
    sede: data.sede,
    ubicacion: data.ubicacion !== undefined && data.ubicacion !== null && data.ubicacion !== '' ? normalizeUbicacionEstante(data.ubicacion) : data.ubicacion,
    responsable: data.responsable === '' ? null : data.responsable,
    fecha_adquisicion: data.fecha_adquisicion === '' ? null : data.fecha_adquisicion,
    valor_estimado: data.valor_estimado !== undefined && data.valor_estimado !== '' ? Number(data.valor_estimado) || 0 : (withDefaults ? 0 : undefined),
    descripcion: data.descripcion ?? data.description ?? data.observaciones,
    observaciones: data.observaciones,
    imagen_url: data.imagen_url,
  };
  if (withDefaults) {
    mapped.subcategoria = mapped.subcategoria || 'Instrumentación';
    mapped.condicion = mapped.condicion || 'Bueno';
    mapped.estado = mapped.estado || 'Disponible';
    mapped.area_asignada = mapped.area_asignada || 'Robótica';
    mapped.sede = mapped.sede || 'Medellín';
    mapped.ubicacion = mapped.ubicacion || 'Laboratorio de Robótica';
    mapped.fecha_adquisicion = mapped.fecha_adquisicion || new Date().toISOString().split('T')[0];
  }
  const out = {};
  for (const col of ELECTRONICA_COLUMNS) {
    if (mapped[col] !== undefined) out[col] = mapped[col];
  }
  return out;
}

export function pickConsumiblePayload(data = {}) {
  const rawEstante = data.ubicacion_estante ?? data.caja;
  const mapped = {
    id: data.id,
    material: data.material ?? data.name,
    categoria: data.categoria ?? data.category,
    disponible: data.disponible !== undefined && data.disponible !== '' ? (parseInt(data.disponible, 10) || 0) : undefined,
    minimo: data.minimo !== undefined && data.minimo !== '' ? (parseInt(data.minimo, 10) || 0) : undefined,
    ubicacion: data.ubicacion ?? data.location,
    descripcion: data.descripcion ?? data.description,
    caracteristicas: data.caracteristicas,
    estado: data.estado,
    condicion: data.condicion,
    observaciones: data.observaciones ?? data.notas,
    valor_compra: data.valor_compra === '' ? null : data.valor_compra,
    fecha_compra: data.fecha_compra === '' ? null : data.fecha_compra,
    fecha_vencimiento_garantia: data.fecha_vencimiento_garantia === '' ? null : data.fecha_vencimiento_garantia,
    area: data.area ?? data.area_asignada,
    ubicacion_estante: rawEstante !== undefined && rawEstante !== null && rawEstante !== '' ? normalizeUbicacionEstante(rawEstante) : rawEstante,
    tipo_inventario: data.tipo_inventario,
    imagen_url: data.imagen_url,
  };
  const out = {};
  for (const col of CONSUMIBLES_COLUMNS) {
    if (mapped[col] !== undefined) out[col] = mapped[col];
  }
  return out;
}

export function pickPapeleriaPayload(data = {}, withDefaults = false) {
  const ubicacionVal = data.ubicacion ?? data.sede ?? data.location;
  const sedeVal = data.sede ?? data.ubicacion ?? data.location;
  const rawEstante = data.ubicacion_estante ?? data.caja;
  const mapped = {
    id: data.id,
    material: data.material ?? data.name,
    categoria: data.categoria ?? data.category ?? (withDefaults ? 'Papelería' : undefined),
    descripcion: data.descripcion ?? data.description,
    caracteristicas: data.caracteristicas,
    disponible: data.disponible !== undefined && data.disponible !== '' ? (parseInt(data.disponible, 10) || 0) : (withDefaults ? 0 : undefined),
    minimo: data.minimo !== undefined && data.minimo !== '' ? (parseInt(data.minimo, 10) || 0) : (withDefaults ? 3 : undefined),
    sede: sedeVal ?? (withDefaults ? 'Oficina FMO' : undefined),
    ubicacion: ubicacionVal ?? (withDefaults ? 'Oficina FMO' : undefined),
    ubicacion_estante: rawEstante !== undefined && rawEstante !== null && rawEstante !== '' ? normalizeUbicacionEstante(rawEstante) : rawEstante,
    estado: data.estado ?? (withDefaults ? 'Bueno' : undefined),
    condicion: data.condicion ?? (withDefaults ? 'Nuevo' : undefined),
    observaciones: data.observaciones ?? data.notas,
    valor_compra: data.valor_compra === '' ? null : data.valor_compra,
    fecha_compra: data.fecha_compra === '' ? null : data.fecha_compra,
    fecha_vencimiento_garantia: data.fecha_vencimiento_garantia === '' ? null : data.fecha_vencimiento_garantia,
    area: data.area ?? data.area_asignada ?? (withDefaults ? 'TeachLabs' : undefined),
    area_asignada: data.area_asignada ?? data.area ?? (withDefaults ? 'TeachLabs' : undefined),
    responsable: data.responsable,
    subtipo: data.subtipo ?? (withDefaults ? 'papeleria' : undefined),
    tipo_inventario: data.tipo_inventario ?? (withDefaults ? 'papeleria' : undefined),
    imagen_url: data.imagen_url,
  };
  const out = {};
  for (const col of PAPELERIA_COLUMNS) {
    if (mapped[col] !== undefined) out[col] = mapped[col];
  }
  return out;
}

export function getAuthToken() {
  try {
    return typeof window !== 'undefined' ? localStorage.getItem('siga_token') : null;
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isModifying = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  // 1. Si es una acción que modifica datos, bloquear si la sesión está caducada
  if (isModifying) {
    const sessionCheck = validateActiveSession();
    if (!sessionCheck.isValid) {
      forceLogout(sessionCheck.message);
      const error = new Error(`Acción bloqueada (${method}): Sesión caducada por inactividad o token vencido.`);
      error.status = 401;
      throw error;
    }
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const token = getAuthToken();
  if (token) {
    recordActivity(false);
  }
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  });

  // 2. Interceptar 401 Unauthorized inmediatamente (solo cierra sesión si había una abierta)
  if (res.status === 401) {
    if (token) {
      forceLogout('Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente para continuar.');
    }
    const error = new Error('Sesión caducada (401 Unauthorized)');
    error.status = 401;
    throw error;
  }

  const json = await res.json().catch(() => null);

  // 3. Interceptar respuestas con error de token expirado en el cuerpo
  if (
    json?.error?.toLowerCase?.().includes('jwt expired') ||
    json?.message?.toLowerCase?.().includes('jwt expired') ||
    json?.error?.toLowerCase?.().includes('token expirado') ||
    json?.message?.toLowerCase?.().includes('token expirado') ||
    json?.error?.toLowerCase?.().includes('token inválido') ||
    json?.message?.toLowerCase?.().includes('token inválido')
  ) {
    forceLogout('Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente para continuar.');
    const error = new Error('Sesión caducada (JWT expired)');
    error.status = 401;
    throw error;
  }

  if (!res.ok) {
    const message = json?.message || json?.error || `Error HTTP ${res.status} al consultar ${path}`;
    const error = new Error(message);
    error.status = res.status;
    if (json?.code) error.code = json.code;
    if (json?.existingCode) error.existingCode = json.existingCode;
    if (json?.nextAvailableCode) error.nextAvailableCode = json.nextAvailableCode;
    error.response = { data: json, status: res.status };
    throw error;
  }

  // Movimientos que el backend ya dejó en el historial: evita registrarlos dos veces
  if (isModifying && json?.historial_registrado) {
    registrarHistorialServidor(json.historial_registrado);
  }

  return json;
}

// Normalizador universal de respuestas tipo arreglo
export const extraerArreglo = (res) => {
  const data = res?.data !== undefined ? res.data : res;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.data)) return data.data;
  if (data && Array.isArray(data.activos)) return data.activos;
  if (data && Array.isArray(data.equipos)) return data.equipos;
  if (data && Array.isArray(data.consumibles)) return data.consumibles;
  if (data && Array.isArray(data.prestamos)) return data.prestamos;
  if (data && Array.isArray(data.historial)) return data.historial;
  if (data && Array.isArray(data.proyectos)) return data.proyectos;
  if (data && Array.isArray(data.usuarios)) return data.usuarios;
  if (data && Array.isArray(data.remisiones)) return data.remisiones;
  if (data && Array.isArray(data.entregas)) return data.entregas;
  console.warn('Estructura de respuesta inesperada (se esperaba arreglo):', data);
  return []; // Fallback seguro para no romper la interfaz
};

const isUuidValue = (val) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(val || '').trim());

// Notificador ligero entre pestañas del mismo navegador (sin crear dependencia circular)
const notifyComprasSyncChannel = (payload = {}) => {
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
    // Ignorar en entornos sin BroadcastChannel
  }
};

export const inventoryApi = {
  // 1. Activos
  getActivos: async (options = {}) => {
    const json = await request('/activos', options);
    return extraerArreglo(json);
  },

  getActivoByPlaca: async (placa, options = {}) => {
    const json = await request(`/activos/${encodeURIComponent(placa)}`, options);
    const data = json?.data !== undefined ? json.data : json;
    if (!data) {
      throw new Error(`No se encontró el activo con placa ${placa}`);
    }
    return data;
  },

  getNextAvailableCode,

  getSiguienteCodigoActivo: async (prefix = MODULE_CODE_DEFAULTS.activos.prefix) => {
    const placa = await getNextAvailableCode('activos', 'placa', prefix, {
      minPadding: MODULE_CODE_DEFAULTS.activos.minPadding,
    });
    return { code: placa, placa };
  },

  getSiguienteCodigoConsumible: async (prefix = MODULE_CODE_DEFAULTS.consumibles.prefix) => {
    const id = await getNextAvailableCode('consumibles', 'id', prefix, {
      minPadding: MODULE_CODE_DEFAULTS.consumibles.minPadding,
    });
    return { code: id, id };
  },

  getSiguienteCodigoPapeleria: async (prefix = MODULE_CODE_DEFAULTS.papeleria.prefix) => {
    const id = await getNextAvailableCode('papeleria', 'id', prefix, {
      minPadding: MODULE_CODE_DEFAULTS.papeleria.minPadding,
    });
    return { code: id, id };
  },

  createActivo: async (data) => {
    const cleanPayload = pickActivoPayload(data);
    let apiSuccess = null;
    try {
      const json = await request('/activos', {
        method: 'POST',
        body: JSON.stringify(cleanPayload),
      });
      apiSuccess = json?.data !== undefined ? json.data : json;
    } catch (err) {
      rethrowConfirmedApiConflict(err);
      console.warn('Aviso API POST /activos, intentando Supabase:', err?.message);
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data: supaData, error } = await supabaseWriteSafe(supabase, 'activos', 'insert', cleanPayload);
        if (error) {
          await resolveDuplicateOnSupabaseInsert({
            tabla: 'activos',
            columnaCodigo: 'placa',
            error,
            submittedCode: cleanPayload.placa,
            apiErr: err,
            allowSerialCheck: true,
          });
        }
        if (supaData) return supaData;
      }
      throw err;
    }

    // Sincronizar columnas adicionales en Supabase si el backend no devolvió alguna
    try {
      const { supabase } = await import('./supabase');
      if (supabase && cleanPayload.placa) {
        await supabaseWriteSafe(
          supabase,
          'activos',
          'update',
          cleanPayload,
          (q) => q.eq('placa', cleanPayload.placa)
        );
      }
    } catch (_) { }

    return apiSuccess || cleanPayload;
  },

  updateActivo: async (placa, updates) => {
    const cleanPatch = pickActivoPayload(updates);
    let apiSuccess = null;
    try {
      const json = await request(`/activos/${encodeURIComponent(placa)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPatch),
      });
      apiSuccess = json?.data !== undefined ? json.data : json;
    } catch (err) {
      console.warn(`API /activos/${placa} error:`, err.message);
    }

    // Actualización directa y resiliente en Supabase (tolerante a columnas opcionales PGRST204)
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const areaAsignada = updates.area_asignada || updates.area || 'Nuevas Tecnologías';
        const patch = {
          ...cleanPatch,
          area_asignada: areaAsignada,
          area: areaAsignada,
        };
        const targetPlaca = String(placa || updates.placa || '').trim();
        const targetId = updates.id && !String(updates.id).startsWith('eq-') ? updates.id : null;

        if (targetId) {
          await supabaseWriteSafe(supabase, 'equipos', 'update', patch, (q) => q.eq('id', targetId));
          await supabaseWriteSafe(supabase, 'activos', 'update', patch, (q) => q.eq('id', targetId));
        } else if (targetPlaca) {
          await supabaseWriteSafe(supabase, 'equipos', 'update', patch, (q) => q.eq('placa', targetPlaca));
          await supabaseWriteSafe(supabase, 'activos', 'update', patch, (q) => q.eq('placa', targetPlaca));
        }
      }
    } catch (sbE) {
      console.warn('Aviso Supabase updateActivo:', sbE?.message);
    }

    return apiSuccess || { placa, ...cleanPatch };
  },

  // 2. Consumibles
  getConsumibles: async (options = {}) => {
    let list = [];
    try {
      const json = await request('/consumibles', options);
      list = extraerArreglo(json);
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    // Fallback o enriquecimiento con Supabase si está disponible
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase.from('consumibles').select('*');
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query;
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && Array.isArray(data) && data.length > 0) {
          const sbMap = new Map(data.map(item => [item.id, item]));
          if (list.length > 0) {
            list = list.map(item => {
              const sbItem = sbMap.get(item.id);
              return sbItem ? { ...item, ...sbItem } : item;
            });
          } else {
            list = data;
          }
        }
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    // Enriquecer con customAreas guardadas en localStorage
    try {
      if (typeof window !== 'undefined') {
        const customAreas = JSON.parse(localStorage.getItem('siga_custom_areas') || '{}');
        list = list.map(c => {
          const saved = customAreas[c.id] || customAreas[c.codigo] || customAreas[c.placa];
          return saved ? { ...c, area: saved, area_asignada: saved } : c;
        });
      }
    } catch (_) { }

    return list;
  },

  getConsumibleById: async (id, options = {}) => {
    // Intentar consulta directa al endpoint específico si existe
    try {
      const json = await request(`/consumibles/${encodeURIComponent(id)}`, options);
      const data = json?.data !== undefined ? json.data : json;
      if (data && typeof data === 'object' && (data.id || data.codigo)) return data;
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
      // Fallback a lista completa
    }

    // Buscar en la lista de consumibles
    const jsonAll = await request('/consumibles', options);
    const list = extraerArreglo(jsonAll);
    const normalizedId = String(id).toLowerCase().trim();
    const found = list.find((c) => String(c.id || c.codigo || '').toLowerCase().trim() === normalizedId);
    if (!found) {
      throw new Error(`Material o consumible con código "${id}" no encontrado`);
    }
    return found;
  },

  getEquipoElectronicaById: async (idOrPlaca, options = {}) => {
    const rawId = String(idOrPlaca || '').trim();
    if (!rawId) {
      throw new Error('Identificador de equipo de electrónica no proporcionado');
    }

    try {
      const json = await request(`/equipos-electronica/${encodeURIComponent(rawId)}`, options);
      const data = json?.data !== undefined ? json.data : json;
      if (data && (data.placa || data.id)) return data;
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase.from('equipos_electronica').select('*');
        query = isUuidValue(rawId) ? query.eq('id', rawId) : query.ilike('placa', rawId);
        query = query.limit(1);
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query.maybeSingle();
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && data) return data;
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    throw new Error(`No se encontró el equipo de electrónica con placa "${rawId}"`);
  },

  getPapeleriaById: async (id, options = {}) => {
    const rawId = String(id || '').trim();
    const normalizedId = rawId.toLowerCase();
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase
          .from('papeleria')
          .select('*')
          .eq('id', rawId)
          .limit(1);
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query.maybeSingle();
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && data) return data;
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    try {
      const catalogoModule = await import('../data/catalogoPapeleriaFMO.json');
      const cat = catalogoModule.default || catalogoModule;
      const found = Array.isArray(cat) && cat.find((p) => String(p.id || '').toLowerCase().trim() === normalizedId);
      if (found) return found;
    } catch (_) { }

    throw new Error(`No se encontró el material de papelería con código "${rawId}"`);
  },

  getMobiliarioById: async (idOrPlaca, options = {}) => {
    const rawId = String(idOrPlaca || '').trim();
    if (!rawId) {
      throw new Error('Identificador de mobiliario no proporcionado');
    }

    try {
      const json = await request(`/mobiliario/${encodeURIComponent(rawId)}`, options);
      const data = json?.data !== undefined ? json.data : json;
      if (data && (data.placa || data.id)) return data;
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase.from('mobiliario').select('*');
        query = isUuidValue(rawId) ? query.eq('id', rawId) : query.ilike('placa', rawId);
        query = query.limit(1);
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query.maybeSingle();
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && data) return data;
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    throw new Error(`No se encontró el mobiliario con placa "${rawId}"`);
  },

  // Obtener ítem universal (sea equipo tecnológico, mobiliario, robótica o papelería)
  // Ficha pública del código QR (sin sesión): solo datos no sensibles
  getItemPublico: async (id) => {
    const rawId = String(id || '').trim();
    if (!rawId) throw new Error('Código requerido.');
    const res = await fetch(`${API_BASE}/activos/publico/${encodeURIComponent(rawId)}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json?.item) {
      throw new Error(json?.message || `No se encontró ningún registro para el código "${rawId}".`);
    }
    const tipoMap = {
      TECNOLOGIA: 'tecnologia',
      MOBILIARIO: 'mobiliario',
      PAPELERIA: 'papeleria',
      ROBOTICA: 'robotica',
      ELECTRONICA: 'electronica',
    };
    const tipo = tipoMap[String(json.tipo || '').toUpperCase()] || 'tecnologia';
    return { ...json.item, __tipo: tipo, tipo };
  },

  getItemUniversal: async (id) => {
    const rawId = String(id || '').trim();
    const idLower = rawId.toLowerCase();

    // 0. Si es Equipo de Electrónica (ELE-XXXX)
    if (idLower.startsWith('ele')) {
      try {
        const data = await inventoryApi.getEquipoElectronicaById(rawId);
        if (data) {
          return { ...data, __tipo: 'electronica', tipo: 'electronica' };
        }
      } catch (_) { }
    }

    // 1. Si es Mobiliario (MOB-XXXX)
    if (idLower.startsWith('mob')) {
      try {
        const data = await inventoryApi.getMobiliarioById(rawId);
        if (data) {
          return { ...data, __tipo: 'mobiliario', tipo: 'mobiliario' };
        }
      } catch (_) { }
    }

    // 2. Si es Papelería (PapeXXXX)
    if (idLower.startsWith('pape')) {
      try {
        const { supabase } = await import('./supabase');
        if (supabase) {
          const { data, error } = await supabase
            .from('papeleria')
            .select('*')
            .eq('id', rawId)
            .limit(1)
            .maybeSingle();
          if (!error && data) {
            return { ...data, __tipo: 'papeleria', tipo: 'papeleria' };
          }
        }
      } catch (_) { }

      try {
        const catalogoModule = await import('../data/catalogoPapeleriaFMO.json');
        const cat = catalogoModule.default || catalogoModule;
        const found = Array.isArray(cat) && cat.find(p => String(p.id).toLowerCase() === idLower);
        if (found) {
          return { ...found, __tipo: 'papeleria', tipo: 'papeleria' };
        }
      } catch (_) { }
    }

    // 3. Si es Robótica / Consumible (RobXXXX)
    if (idLower.startsWith('rob')) {
      try {
        const c = await inventoryApi.getConsumibleById(rawId);
        return { ...c, __tipo: 'robotica', tipo: 'robotica' };
      } catch {
        // Fallback a activos
      }
    }

    // 4. Búsqueda principal como Activo Tecnológico
    try {
      const a = await inventoryApi.getActivoByPlaca(rawId);
      let activoObj = { ...a, __tipo: 'equipo', tipo: 'tecnologia' };

      // Buscar si tiene préstamo activo asociado para enriquecer la ubicación y custodio vigente
      try {
        const prestamos = await inventoryApi.getPrestamos();
        if (Array.isArray(prestamos)) {
          const placaComp = rawId.toLowerCase();
          const prestamoActivo = prestamos.find((p) => {
            const matchPlaca = String(p.placa_activo || p.item_id || p.itemId || '').toLowerCase() === placaComp;
            const pEstado = String(p.estado || p.status || '').toLowerCase();
            const esActivo = pEstado === 'activo' || pEstado.includes('préstamo') || pEstado.includes('prestamo') || pEstado.includes('pendiente');
            return matchPlaca && esActivo;
          });

          if (prestamoActivo) {
            activoObj.prestamo_activo = {
              id: prestamoActivo.id,
              sede: prestamoActivo.sede,
              responsable: prestamoActivo.solicitante || prestamoActivo.responsable || prestamoActivo.person || prestamoActivo.usuario_nombre,
              usuario_nombre: prestamoActivo.solicitante || prestamoActivo.responsable || prestamoActivo.person || prestamoActivo.usuario_nombre,
              ubicacion_especifica: prestamoActivo.ubicacion_especifica || prestamoActivo.ubicacion,
              motivo: prestamoActivo.motivo || prestamoActivo.motive,
              fecha_salida: prestamoActivo.fecha_salida || prestamoActivo.date,
              fecha_devolucion_esperada: prestamoActivo.fecha_devolucion_esperada || prestamoActivo.expectedReturn,
              estado: prestamoActivo.estado || prestamoActivo.status,
            };
            activoObj.estado = 'En campo';
          }
        }
      } catch (_) { }

      return activoObj;
    } catch (errActivo) {
      // 5. Fallbacks cruzados
      try {
        const c = await inventoryApi.getConsumibleById(rawId);
        return { ...c, __tipo: 'robotica', tipo: 'robotica' };
      } catch (_) { }

      try {
        const mob = await inventoryApi.getMobiliarioById(rawId);
        if (mob) return { ...mob, __tipo: 'mobiliario', tipo: 'mobiliario' };
      } catch (_) { }

      try {
        const ele = await inventoryApi.getEquipoElectronicaById(rawId);
        if (ele) return { ...ele, __tipo: 'electronica', tipo: 'electronica' };
      } catch (_) { }

      try {
        const { supabase } = await import('./supabase');
        if (supabase) {
          // Intentar en papeleria
          const { data: pap } = await supabase
            .from('papeleria')
            .select('*')
            .eq('id', rawId)
            .limit(1)
            .maybeSingle();
          if (pap) return { ...pap, __tipo: 'papeleria', tipo: 'papeleria' };
        }
      } catch (_) { }

      throw new Error(errActivo.message || `No se encontró ningún activo, mobiliario o material con el código "${rawId}"`);
    }
  },

  // 3. Préstamos
  getPrestamos: async (options = {}) => {
    const json = await request('/prestamos', options);
    return extraerArreglo(json);
  },

  createPrestamo: async (data) => {
    const fechaNormalizada =
      data.fecha_devolucion_esperada && String(data.fecha_devolucion_esperada).trim() !== ''
        ? String(data.fecha_devolucion_esperada).trim()
        : null;
    const payload = {
      ...data,
      fecha_devolucion_esperada: fechaNormalizada,
    };

    // El backend valida stock, registra cada unidad como préstamo individual,
    // actualiza el estado del equipo y escribe el historial en una sola transacción.
    // Si falla, el error se propaga para que la pantalla no muestre un préstamo que no existe.
    const json = await request('/prestamos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const res = json?.data !== undefined ? json.data : json;

    return res || payload;
  },

  updatePrestamo: async (id, data) => {
    const hasFecha = data.fecha_devolucion_esperada !== undefined;
    const fechaNormalizada =
      data.fecha_devolucion_esperada && String(data.fecha_devolucion_esperada).trim() !== ''
        ? String(data.fecha_devolucion_esperada).trim()
        : null;
    const payload = {
      ...data,
      ...(hasFecha ? { fecha_devolucion_esperada: fechaNormalizada } : {}),
    };

    // 1. Intentar actualización directa en Supabase
    try {
      const { supabase } = await import('./supabase');
      if (supabase && id) {
        const patch = {};
        if (hasFecha) patch.fecha_devolucion_esperada = fechaNormalizada;
        if (data.observaciones !== undefined) patch.motivo = data.observaciones;
        if (data.motivo !== undefined) patch.motivo = data.motivo;

        const { data: res, error } = await supabase
          .from('prestamos')
          .update(patch)
          .eq('id', id)
          .select()
          .maybeSingle();

        if (!error && res) return res;
      }
    } catch (_) { }

    // 2. Fallback a endpoint REST
    const json = await request(`/prestamos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return json?.data !== undefined ? json.data : json;
  },

  // El backend marca el préstamo como devuelto, libera el equipo y registra la devolución.
  // Si falla, el error se propaga para no mostrar un retorno que no ocurrió.
  devolverPrestamo: async (id) => {
    const json = await request(`/prestamos/${id}/devolver`, {
      method: 'PUT',
    });
    return json?.data !== undefined ? json.data : json;
  },

  // Devuelve varios préstamos en una sola operación (todo o nada)
  devolverPrestamosLote: async (ids = []) => {
    const json = await request('/prestamos/devolver-lote', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    return json;
  },

  // Operación coordinada multi-categoría (Préstamos y Entregas en una sola operación)
  registrarOperacionMultiCategoria: async (payload = {}) => {
    const custodio = String(
      payload.person || payload.solicitante || payload.responsable_recibe || ''
    ).trim();
    const documento = payload.solicitante_documento ? String(payload.solicitante_documento).trim() : null;
    const sede = String(payload.sede || 'Medellín').trim() || 'Medellín';
    const proyecto = String(payload.proyecto || '').trim();
    const motivoBase = String(payload.motivo || payload.motive || '').trim();
    const fechaSalida = payload.fecha_salida || new Date().toISOString().split('T')[0];
    const fechaDevolucion =
      payload.fecha_devolucion_esperada && String(payload.fecha_devolucion_esperada).trim() !== ''
        ? String(payload.fecha_devolucion_esperada).trim()
        : null;
    const rawItems = Array.isArray(payload.items) ? payload.items : [];

    // 1. Intentar primero el endpoint atómico transaccional en backend Express
    try {
      const json = await request('/operaciones/multi-categoria', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          person: custodio,
          solicitante: custodio,
          solicitante_documento: documento,
          sede,
          proyecto,
          motivo: motivoBase,
          fecha_salida: fechaSalida,
          fecha_devolucion_esperada: fechaDevolucion,
          items: rawItems,
        }),
      });
      return json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      const code = String(apiErr?.code || apiErr?.response?.data?.code || '').trim();
      const status = Number(apiErr?.status || apiErr?.response?.status || 0);
      // Errores de validación / stock insuficiente / sesión / constraint: propagar sin fallback
      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 409 ||
        status === 422 ||
        ['INSUFFICIENT_STOCK', 'ITEM_NOT_FOUND', 'VALIDATION_ERROR', 'EMPTY_CART', 'MOBILIARIO_PRESTAMO_CONSTRAINT'].includes(code)
      ) {
        throw apiErr;
      }
      console.warn('Aviso /operaciones/multi-categoria no disponible, ejecutando flujo coordinado:', apiErr?.message);
    }

    // 2. Orquestador coordinado con pre-validación fresca obligatoria antes de cualquier escritura
    const { supabase } = await import('./supabase');
    if (!custodio) {
      throw new Error('Debes indicar el Custodio / Solicitante Responsable.');
    }
    if (rawItems.length === 0) {
      throw new Error('Debes agregar al menos un ítem a la operación.');
    }

    // Consolidar cantidades por módulo/código
    const equiposReq = [];
    const qtyBuckets = { electronica: new Map(), mobiliario: new Map(), consumibles: new Map(), papeleria: new Map() };
    const eqSeen = new Set();

    for (const it of rawItems) {
      if (!it || typeof it !== 'object') continue;
      const cat = String(it.categoriaKey || '').toLowerCase();
      const qty = Math.max(1, parseInt(it.cantidad ?? it.cantidadEntrega, 10) || 1);
      if (cat === 'equipos') {
        const placa = String(it.placa || it.code || it.id || '').trim();
        if (!placa || eqSeen.has(placa.toUpperCase())) continue;
        eqSeen.add(placa.toUpperCase());
        equiposReq.push({ categoriaKey: 'equipos', placa, nombre: it.nombre || placa });
      } else if (qtyBuckets[cat]) {
        const code = String(it.rawId || it.placa || it.code || it.id || '').trim();
        if (!code) continue;
        const map = qtyBuckets[cat];
        const k = code.toUpperCase();
        const prev = map.get(k);
        if (prev) prev.cantidad += qty;
        else map.set(k, { categoriaKey: cat, code, nombre: it.nombre || code, cantidad: qty });
      }
    }

    const electronicaReq = [...qtyBuckets.electronica.values()];
    const mobiliarioReq = [...qtyBuckets.mobiliario.values()];
    const consumiblesReq = [...qtyBuckets.consumibles.values()];
    const papeleriaReq = [...qtyBuckets.papeleria.values()];

    // Consultar estado fresco en Supabase/API antes de escribir
    const [activosFresh, electronicaFresh, mobiliarioFresh, consumiblesFresh, papeleriaFresh, prestamosFresh] = await Promise.all([
      equiposReq.length > 0 ? inventoryApi.getActivos().catch(() => []) : Promise.resolve([]),
      electronicaReq.length > 0 ? inventoryApi.getEquiposElectronica().catch(() => []) : Promise.resolve([]),
      mobiliarioReq.length > 0 ? inventoryApi.getMobiliario().catch(() => []) : Promise.resolve([]),
      consumiblesReq.length > 0 ? inventoryApi.getConsumibles().catch(() => []) : Promise.resolve([]),
      papeleriaReq.length > 0 ? inventoryApi.getPapeleria().catch(() => []) : Promise.resolve([]),
      (electronicaReq.length > 0 || mobiliarioReq.length > 0) ? inventoryApi.getPrestamos().catch(() => []) : Promise.resolve([]),
    ]);

    const prestadasPorPlaca = new Map();
    for (const p of Array.isArray(prestamosFresh) ? prestamosFresh : []) {
      const est = String(p?.estado || 'Activo').toLowerCase().trim();
      if (['devuelto', 'cancelado', 'anulado', 'cerrado'].includes(est)) continue;
      const clave = String(p?.placa_activo || '').toUpperCase().trim();
      if (!clave) continue;
      prestadasPorPlaca.set(clave, (prestadasPorPlaca.get(clave) || 0) + Math.max(1, Number(p.cantidad) || 1));
    }

    // Validar equipos
    for (const reqEq of equiposReq) {
      const found = (activosFresh || []).find((a) => String(a?.placa || '').toUpperCase().trim() === reqEq.placa.toUpperCase());
      if (!found) {
        const err = new Error(`El equipo "${reqEq.nombre}" (${reqEq.placa}) no se encontró en el inventario.`);
        err.status = 409;
        throw err;
      }
      if (String(found.estado || 'Disponible').toLowerCase().trim() !== 'disponible') {
        const err = new Error(`El equipo "${found.nombre || reqEq.nombre}" (${reqEq.placa}) ya no está disponible (estado: ${found.estado}).`);
        err.status = 409;
        throw err;
      }
    }

    // Validar electrónica
    for (const reqEle of electronicaReq) {
      const found = (electronicaFresh || []).find((e) => String(e?.placa || '').toUpperCase().trim() === reqEle.code.toUpperCase());
      if (!found) {
        const err = new Error(`El equipo "${reqEle.nombre}" (${reqEle.code}) no se encontró en el catálogo.`);
        err.status = 409;
        throw err;
      }
      if (/baja|repara|mantenim|dañ|averi/.test(String(found.estado || '').toLowerCase())) {
        const err = new Error(`El equipo "${found.nombre || reqEle.nombre}" (${reqEle.code}) está fuera de servicio (${found.estado}).`);
        err.status = 409;
        throw err;
      }
      const total = found.cantidad !== undefined && found.cantidad !== null ? Math.max(0, parseInt(found.cantidad, 10) || 0) : 1;
      const prestadas = prestadasPorPlaca.get(reqEle.code.toUpperCase()) || 0;
      const libres = Math.max(0, total - prestadas);
      if (libres < reqEle.cantidad) {
        const err = new Error(`Stock insuficiente para "${found.nombre || reqEle.nombre}" (${reqEle.code}): solicitaste ${reqEle.cantidad}, disponibles ${libres}.`);
        err.status = 409;
        throw err;
      }
    }

    // Validar mobiliario
    const mobiliarioValidated = [];
    for (const reqMob of mobiliarioReq) {
      const found = (mobiliarioFresh || []).find(
        (m) => String(m?.placa || '').toUpperCase().trim() === reqMob.code.toUpperCase() || String(m?.id || '') === reqMob.code
      );
      if (!found) {
        const err = new Error(`El mobiliario "${reqMob.nombre}" (${reqMob.code}) no se encontró en el catálogo.`);
        err.status = 409;
        throw err;
      }
      if (/baja|dañ|malo|inserv/.test(String(found.estado_conservacion || found.estado || '').toLowerCase())) {
        const err = new Error(`El mobiliario "${found.nombre || reqMob.nombre}" (${found.placa}) no está apto para préstamo.`);
        err.status = 409;
        throw err;
      }
      const total = found.cantidad !== undefined && found.cantidad !== null ? Math.max(0, parseInt(found.cantidad, 10) || 0) : 1;
      const prestadas = prestadasPorPlaca.get(String(found.placa || reqMob.code).toUpperCase()) || 0;
      const libres = Math.max(0, total - prestadas);
      if (libres < reqMob.cantidad) {
        const err = new Error(`Stock insuficiente para "${found.nombre || reqMob.nombre}" (${found.placa}): solicitaste ${reqMob.cantidad}, disponibles ${libres}.`);
        err.status = 409;
        throw err;
      }
      mobiliarioValidated.push({ row: found, req: reqMob });
    }

    // Validar consumibles
    const consumiblesValidated = [];
    for (const reqCons of consumiblesReq) {
      const found = (consumiblesFresh || []).find((c) => String(c?.id || '').toUpperCase().trim() === reqCons.code.toUpperCase());
      if (!found) {
        const err = new Error(`El consumible "${reqCons.nombre}" (${reqCons.code}) no existe en bodega.`);
        err.status = 409;
        throw err;
      }
      const disp = Math.max(0, parseInt(found.disponible, 10) || 0);
      if (disp < reqCons.cantidad) {
        const err = new Error(`Stock insuficiente para "${found.material || reqCons.nombre}" (${found.id}): solicitaste ${reqCons.cantidad}, disponibles ${disp}.`);
        err.status = 409;
        throw err;
      }
      consumiblesValidated.push({ row: found, req: reqCons, disp });
    }

    // Validar papelería
    const papeleriaValidated = [];
    for (const reqPap of papeleriaReq) {
      const found = (papeleriaFresh || []).find((p) => String(p?.id || '').toUpperCase().trim() === reqPap.code.toUpperCase());
      if (!found) {
        const err = new Error(`El insumo "${reqPap.nombre}" (${reqPap.code}) no existe en Papelería.`);
        err.status = 409;
        throw err;
      }
      const disp = Math.max(0, parseInt(found.disponible, 10) || 0);
      if (disp < reqPap.cantidad) {
        const err = new Error(`Stock insuficiente para "${found.material || reqPap.nombre}" (${found.id}): solicitaste ${reqPap.cantidad}, disponibles ${disp}.`);
        err.status = 409;
        throw err;
      }
      papeleriaValidated.push({ row: found, req: reqPap, disp });
    }

    // Ejecutar escrituras coordinadas por módulo
    const motivoPrestamo = [proyecto, motivoBase].filter(Boolean).join(' - ') || 'Préstamo para formación';
    const motivoEntrega = [proyecto, motivoBase].filter(Boolean).join(' - ') || 'Salida de material para taller / semillero';
    let totalPrestamos = 0;
    let totalEntregasItems = 0;
    let totalEntregasUnidades = 0;
    let codigoRemision = null;

    if (equiposReq.length > 0) {
      const unitCodes = equiposReq.map((e) => e.placa);
      await inventoryApi.createPrestamo({
        item_id: unitCodes[0],
        placa_activo: unitCodes[0],
        unitCodes,
        tipo_item: 'activo',
        cantidad: 1,
        solicitante: custodio,
        solicitante_documento: documento,
        sede,
        motivo: motivoPrestamo,
        fecha_salida: fechaSalida,
        fecha_devolucion_esperada: fechaDevolucion,
      });
      totalPrestamos += unitCodes.length;
    }

    if (electronicaReq.length > 0) {
      const unitCodes = electronicaReq.flatMap((e) => Array.from({ length: e.cantidad }, () => e.code));
      await inventoryApi.createPrestamo({
        item_id: unitCodes[0],
        placa_activo: unitCodes[0],
        unitCodes,
        tipo_item: 'electronica',
        cantidad: 1,
        solicitante: custodio,
        solicitante_documento: documento,
        sede,
        motivo: motivoPrestamo,
        fecha_salida: fechaSalida,
        fecha_devolucion_esperada: fechaDevolucion,
      });
      totalPrestamos += unitCodes.length;
    }

    if (mobiliarioValidated.length > 0 && supabase) {
      for (const { row, req } of mobiliarioValidated) {
        const placaMob = row.placa || req.code;
        const rowsToInsert = Array.from({ length: req.cantidad }, () => ({
          placa_activo: placaMob,
          solicitante: custodio,
          sede,
          motivo: motivoPrestamo,
          fecha_salida: fechaSalida,
          fecha_devolucion_esperada: fechaDevolucion,
          estado: 'Activo',
          tipo_item: 'mobiliario',
          cantidad: 1,
        }));
        let { error: mobErr } = await supabase.from('prestamos').insert(rowsToInsert);
        if (mobErr && (mobErr.code === 'PGRST204' || String(mobErr.message || '').includes('column'))) {
          const minimalRows = Array.from({ length: req.cantidad }, () => ({
            placa_activo: placaMob,
            solicitante: custodio,
            sede,
            motivo: motivoPrestamo,
            fecha_salida: fechaSalida,
            fecha_devolucion_esperada: fechaDevolucion,
            estado: 'Activo',
          }));
          const retry = await supabase.from('prestamos').insert(minimalRows);
          mobErr = retry.error;
        }
        if (mobErr) {
          throw new Error(mobErr.message || `No fue posible registrar el préstamo de "${row.nombre || placaMob}".`);
        }
        totalPrestamos += req.cantidad;
        try {
          await registrarAuditoria({
            tipo: 'Préstamo',
            elemento: row.nombre || req.nombre,
            id_referencia: placaMob,
            cantidad: req.cantidad,
            responsable: custodio,
            preserveResponsable: true,
            sede,
            motivo: motivoPrestamo,
          });
        } catch (_) {}
      }
    }

    if (consumiblesValidated.length > 0) {
      const remRes = await inventoryApi.createRemision({
        responsable_recibe: custodio,
        sede,
        proyecto,
        motivo: motivoBase || motivoEntrega,
        items: consumiblesValidated.map(({ row, req }) => ({
          material_id: row.id,
          nombre: row.material || req.nombre,
          cantidad: req.cantidad,
        })),
      });
      codigoRemision = remRes?.codigo_acta || remRes?.remision_id || codigoRemision;
      totalEntregasItems += consumiblesValidated.length;
      totalEntregasUnidades += consumiblesValidated.reduce((acc, c) => acc + c.req.cantidad, 0);
    }

    if (papeleriaValidated.length > 0) {
      const papItemsProcesados = [];
      for (const { row, req, disp } of papeleriaValidated) {
        const nuevoDisp = Math.max(0, disp - req.cantidad);
        await inventoryApi.updatePapeleria(row.id, { disponible: nuevoDisp });
        papItemsProcesados.push({
          material_id: row.id,
          nombre: row.material || req.nombre,
          categoria: 'papeleria',
          cantidad: req.cantidad,
          stock_restante: nuevoDisp,
        });
        try {
          await registrarAuditoria({
            tipo: 'Entrega',
            elemento: row.material || req.nombre,
            id_referencia: row.id,
            cantidad: req.cantidad,
            responsable: custodio,
            preserveResponsable: true,
            sede,
            motivo: motivoEntrega,
          });
        } catch (_) {}
      }

      if (supabase) {
        const year = new Date().getFullYear();
        const papRemId = `REM-${year}-PAP-${Date.now().toString().slice(-4)}`;
        const papTotalUds = papItemsProcesados.reduce((acc, it) => acc + it.cantidad, 0);

        await supabase.from('remisiones_consumibles').insert([{
          remision_id: papRemId,
          codigo_acta: papRemId,
          fecha_entrega: new Date().toISOString(),
          responsable_recibe: custodio,
          sede,
          proyecto,
          motivo: motivoBase || motivoEntrega,
          items: papItemsProcesados,
          total_items: papItemsProcesados.length,
          total_unidades: papTotalUds,
        }]);

        for (const pIt of papItemsProcesados) {
          const { error: entErr } = await supabase.from('entregas_consumibles').insert([{
            remision_id: papRemId,
            material_id: pIt.material_id,
            material_nombre: pIt.nombre,
            cantidad: pIt.cantidad,
            responsable: custodio,
            sede,
            proyecto_motivo: motivoEntrega,
            tipo: 'Consumido',
          }]);
          if (entErr && (entErr.code === '23503' || String(entErr.message || '').toLowerCase().includes('foreign key'))) {
            await supabase.from('entregas_consumibles').insert([{
              remision_id: papRemId,
              material_id: null,
              material_nombre: `[${pIt.material_id}] ${pIt.nombre}`,
              cantidad: pIt.cantidad,
              responsable: custodio,
              sede,
              proyecto_motivo: motivoEntrega,
              tipo: 'Consumido',
            }]);
          }
        }
        if (!codigoRemision) codigoRemision = papRemId;
      }

      totalEntregasItems += papeleriaValidated.length;
      totalEntregasUnidades += papItemsProcesados.reduce((acc, it) => acc + it.cantidad, 0);
    }

    return {
      resumen: {
        totalPrestamos,
        totalEntregasItems,
        totalEntregasUnidades,
        codigoRemision,
      },
    };
  },

  // 2.1 Entregas y Remisiones de Consumibles
  getRemisiones: async (options = {}) => {
    const json = await request('/consumibles/remisiones', options);
    return extraerArreglo(json);
  },

  createRemision: async (data) => {
    const json = await request('/consumibles/remisiones', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return json?.data !== undefined ? json.data : json;
  },

  getEntregas: async (options = {}) => {
    const json = await request('/consumibles/entregas', options);
    return extraerArreglo(json);
  },

  createEntrega: async (data) => {
    const json = await request('/consumibles/entregas', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return json?.data !== undefined ? json.data : json;
  },

  // 2.2 Mobiliario y Enseres Institucionales
  getMobiliario: async (options = {}) => {
    try {
      const json = await request('/mobiliario', options);
      const list = extraerArreglo(json);
      if (Array.isArray(list)) return list;
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
      console.warn('Aviso al consultar /mobiliario en Express, intentando Supabase:', err.message);
    }
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data, error } = await supabase
          .from('mobiliario')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) return data;
      }
    } catch (_) {}
    return [];
  },

  // 2.2b Papelería Institucional
  getPapeleria: async (options = {}) => {
    try {
      const json = await request('/papeleria', options);
      const list = extraerArreglo(json);
      if (Array.isArray(list)) return list;
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
      console.warn('Aviso al consultar /papeleria en Express, intentando Supabase:', err.message);
    }
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data, error } = await supabase
          .from('papeleria')
          .select('*')
          .order('id', { ascending: true });
        if (!error && Array.isArray(data)) return data;
      }
    } catch (_) {}
    return [];
  },

  createPapeleria: async (data) => {
    const payload = pickPapeleriaPayload(data, true);
    let savedRow = null;
    try {
      const json = await request('/papeleria', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      savedRow = json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      rethrowConfirmedApiConflict(apiErr);
      console.warn('Aviso createPapeleria Express, intentando Supabase:', apiErr?.message);
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data: supaData, error } = await supabaseWriteSafe(supabase, 'papeleria', 'insert', payload);
        if (error) {
          await resolveDuplicateOnSupabaseInsert({
            tabla: 'papeleria',
            columnaCodigo: 'id',
            error,
            submittedCode: payload.id,
            apiErr,
          });
        }
        savedRow = supaData;
      } else {
        throw apiErr;
      }
    }
    return savedRow || payload;
  },

  updatePapeleria: async (id, data) => {
    const targetId = String(id || data?.id || '').trim();
    const payload = pickPapeleriaPayload(data, false);
    delete payload.id;

    let savedRow = null;
    try {
      const json = await request(`/papeleria/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      savedRow = json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      console.warn('Aviso updatePapeleria Express, intentando Supabase:', apiErr?.message);
    }

    try {
      const { supabase } = await import('./supabase');
      if (supabase && targetId) {
        const { data: supaData } = await supabaseWriteSafe(
          supabase,
          'papeleria',
          'update',
          payload,
          (q) => q.eq('id', targetId)
        );
        if (!savedRow && Array.isArray(supaData) && supaData.length > 0) {
          savedRow = supaData[0];
        }
      }
    } catch (_) { }

    return savedRow || { id: targetId, ...payload };
  },

  createConsumible: async (data) => {
    const cleanConsumible = pickConsumiblePayload(data);
    let savedRow = null;
    try {
      const json = await request('/consumibles', {
        method: 'POST',
        body: JSON.stringify(cleanConsumible),
      });
      savedRow = json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      rethrowConfirmedApiConflict(apiErr);
      console.warn('Aviso createConsumible Express, intentando Supabase:', apiErr?.message);
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data: supaData, error } = await supabaseWriteSafe(supabase, 'consumibles', 'insert', cleanConsumible);
        if (error) {
          await resolveDuplicateOnSupabaseInsert({
            tabla: 'consumibles',
            columnaCodigo: 'id',
            error,
            submittedCode: cleanConsumible.id,
            apiErr,
          });
        }
        savedRow = supaData;
      } else {
        throw apiErr;
      }
    }
    return savedRow || cleanConsumible;
  },

  deleteConsumible: async (id, itemMeta = null) => {
    const targetId = String(id || '').trim();
    if (!targetId) throw new Error('Identificador de consumible requerido.');

    let deletedOnApi = false;
    try {
      const json = await request(`/consumibles/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      });
      assertApiDeleteConfirmed(json, targetId, 'consumible');
      deletedOnApi = true;
    } catch (apiErr) {
      if (isForeignKeyError(apiErr) || apiErr?.isDeleteUnconfirmed || apiErr?.status === 401 || apiErr?.status === 403) {
        throw new Error(buildDeleteErrorMessage(apiErr, 'consumible'));
      }
      console.warn('Aviso DELETE /consumibles Express, intentando Supabase:', apiErr?.message);
    }

    if (!deletedOnApi) {
      const { supabase } = await import('./supabase');
      if (!supabase) {
        throw new Error('No fue posible conectar con la base de datos para eliminar el consumible.');
      }
      const { data, error } = await supabase
        .from('consumibles')
        .delete()
        .ilike('id', targetId)
        .select();
      assertDeletedRows(data, error, targetId, 'consumible');
    }

    const unidades = Number(itemMeta?.cantidad ?? itemMeta?.disponible ?? 0) || 0;
    // El backend ya registra la eliminación en el historial; solo se audita aquí si se borró por Supabase directo
    if (!deletedOnApi) {
      try {
        await registrarAuditoria({
          tipo: 'Baja',
          elemento: itemMeta?.nombre || itemMeta?.material || `Consumible (${targetId})`,
          id_referencia: targetId,
          cantidad: Math.max(1, unidades),
          sede: itemMeta?.sede || itemMeta?.ubicacion || 'Medellín',
          motivo: `Eliminación permanente de consumible de robótica (${targetId}) — Unidades registradas: ${unidades}`,
        });
      } catch (_) { }
    }

    return { ok: true, id: targetId };
  },

  deletePapeleria: async (id, itemMeta = null) => {
    const targetId = String(id || '').trim();
    if (!targetId) throw new Error('Identificador de papelería requerido.');

    let deletedOnApi = false;
    try {
      const json = await request(`/papeleria/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      });
      assertApiDeleteConfirmed(json, targetId, 'insumo de papelería');
      deletedOnApi = true;
    } catch (apiErr) {
      if (isForeignKeyError(apiErr) || apiErr?.isDeleteUnconfirmed || apiErr?.status === 401 || apiErr?.status === 403) {
        throw new Error(buildDeleteErrorMessage(apiErr, 'insumo de papelería'));
      }
      console.warn('Aviso DELETE /papeleria Express, intentando Supabase:', apiErr?.message);
    }

    if (!deletedOnApi) {
      const { supabase } = await import('./supabase');
      if (!supabase) {
        throw new Error('No fue posible conectar con la base de datos para eliminar el insumo.');
      }
      const { data, error } = await supabase
        .from('papeleria')
        .delete()
        .ilike('id', targetId)
        .select();
      assertDeletedRows(data, error, targetId, 'insumo de papelería');
    }

    const unidades = Number(itemMeta?.cantidad ?? itemMeta?.disponible ?? 0) || 0;
    // El backend ya registra la eliminación en el historial; solo se audita aquí si se borró por Supabase directo
    if (!deletedOnApi) {
      try {
        await registrarAuditoria({
          tipo: 'Baja',
          elemento: itemMeta?.nombre || itemMeta?.material || `Papelería (${targetId})`,
          id_referencia: targetId,
          cantidad: Math.max(1, unidades),
          sede: itemMeta?.sede || itemMeta?.ubicacion || 'Medellín',
          motivo: `Eliminación permanente de insumo de papelería (${targetId}) — Unidades registradas: ${unidades}`,
        });
      } catch (_) { }
    }

    return { ok: true, id: targetId };
  },

  getSiguientePlacaMobiliario: async (prefix = MODULE_CODE_DEFAULTS.mobiliario.prefix) => {
    const placa = await getNextAvailableCode('mobiliario', 'placa', prefix, {
      minPadding: MODULE_CODE_DEFAULTS.mobiliario.minPadding,
    });
    return { code: placa, placa };
  },

  createMobiliario: async (data) => {
    const payload = pickMobiliarioPayload(data, true);
    let savedRow = null;
    try {
      const json = await request('/mobiliario', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const resData = json?.data !== undefined ? json.data : json;
      if (resData) savedRow = resData;
    } catch (apiErr) {
      rethrowConfirmedApiConflict(apiErr);
      console.warn('Aviso createMobiliario Express, intentando Supabase:', apiErr?.message);
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data: supaData, error } = await supabaseWriteSafe(supabase, 'mobiliario', 'insert', payload);
        if (error) {
          await resolveDuplicateOnSupabaseInsert({
            tabla: 'mobiliario',
            columnaCodigo: 'placa',
            error,
            submittedCode: payload.placa,
            apiErr,
          });
        }
        if (supaData) savedRow = supaData;
      } else {
        throw apiErr;
      }
    }

    const finalRow = savedRow || payload;
    try {
      await registrarAuditoria({
        tipo: 'Ingreso',
        elemento: finalRow.nombre || payload.nombre || finalRow.placa || 'Mobiliario',
        id_referencia: finalRow.placa || payload.placa,
        cantidad: Number(finalRow.cantidad ?? payload.cantidad) || 1,
        sede: finalRow.sede || payload.sede || 'Medellín',
        motivo: `Alta de mobiliario (${finalRow.placa || payload.placa}) en ${finalRow.sede || payload.sede || 'Medellín'}${finalRow.ubicacion_especifica || payload.ubicacion_especifica ? ` — ${finalRow.ubicacion_especifica || payload.ubicacion_especifica}` : ''}`,
      });
    } catch (_) { }

    return finalRow;
  },

  updateMobiliario: async (idOrPlaca, data, anterior = null) => {
    const target = String(idOrPlaca || data?.id || data?.placa || '').trim();
    const payload = pickMobiliarioPayload(data, false);

    let prevRow = anterior;
    if (!prevRow && target) {
      try {
        const { supabase } = await import('./supabase');
        if (supabase) {
          let qPrev = supabase.from('mobiliario').select('*');
          qPrev = isUuidValue(target) ? qPrev.eq('id', target) : qPrev.ilike('placa', target);
          const { data: foundPrev } = await qPrev.limit(1).maybeSingle();
          if (foundPrev) prevRow = foundPrev;
        }
      } catch (_) { }
    }

    let savedRow = null;
    try {
      const json = await request(`/mobiliario/${encodeURIComponent(target)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const resData = json?.data !== undefined ? json.data : json;
      if (resData) savedRow = resData;
    } catch (apiErr) {
      console.warn('Aviso updateMobiliario Express, intentando Supabase:', apiErr?.message);
      const { supabase } = await import('./supabase');
      if (supabase && target) {
        const { data: supaData, error } = await supabaseWriteSafe(
          supabase,
          'mobiliario',
          'update',
          payload,
          (q) => (isUuidValue(target) ? q.eq('id', target) : q.ilike('placa', target))
        );
        if (error) throw new Error(error.message || apiErr.message);
        if (Array.isArray(supaData) && supaData.length > 0) savedRow = supaData[0];
      } else {
        throw apiErr;
      }
    }

    const placaFinal = savedRow?.placa || payload.placa || prevRow?.placa || target;
    try {
      const resumen = buildChangeSummary(prevRow || {}, payload, CAMPOS_CONFIG_MOBILIARIO);
      await registrarAuditoria({
        tipo: 'Actualización',
        elemento: savedRow?.nombre || payload.nombre || prevRow?.nombre || placaFinal,
        id_referencia: placaFinal,
        cantidad: Number(savedRow?.cantidad ?? payload.cantidad ?? prevRow?.cantidad ?? 1) || 1,
        sede: savedRow?.sede || payload.sede || prevRow?.sede || 'Medellín',
        motivo: resumen || `Actualización de mobiliario (${placaFinal})`,
      });
    } catch (_) { }

    return savedRow || { ...payload, placa: placaFinal };
  },

  deleteMobiliario: async (idOrPlaca, itemMeta = null) => {
    const target = String(idOrPlaca || itemMeta?.placa || itemMeta?.id || '').trim();
    if (!target) throw new Error('Identificador de mobiliario requerido.');
    const placaRef = String(itemMeta?.placa || target).trim();

    let deletedOnApi = false;
    try {
      const json = await request(`/mobiliario/${encodeURIComponent(target)}`, {
        method: 'DELETE',
      });
      assertApiDeleteConfirmed(json, placaRef, 'registro de mobiliario');
      deletedOnApi = true;
    } catch (apiErr) {
      if (isForeignKeyError(apiErr) || apiErr?.isDeleteUnconfirmed || apiErr?.status === 401 || apiErr?.status === 403) {
        throw new Error(buildDeleteErrorMessage(apiErr, 'registro de mobiliario'));
      }
      console.warn('Aviso DELETE /mobiliario Express, intentando Supabase:', apiErr?.message);
    }

    if (!deletedOnApi) {
      const { supabase } = await import('./supabase');
      if (!supabase) {
        throw new Error('No fue posible conectar con la base de datos para eliminar el mobiliario.');
      }
      let delQuery = supabase.from('mobiliario').delete();
      delQuery = isUuidValue(target) ? delQuery.eq('id', target) : delQuery.ilike('placa', target);
      const { data, error } = await delQuery.select();
      assertDeletedRows(data, error, placaRef, 'registro de mobiliario');
    }

    const unidades = Number(itemMeta?.cantidad ?? itemMeta?.disponible ?? 1) || 1;
    // El backend ya registra la eliminación en el historial; solo se audita aquí si se borró por Supabase directo
    if (!deletedOnApi) {
      try {
        await registrarAuditoria({
          tipo: 'Baja',
          elemento: itemMeta?.nombre || `Mobiliario (${placaRef})`,
          id_referencia: placaRef,
          cantidad: Math.max(1, unidades),
          sede: itemMeta?.sede || 'Medellín',
          motivo: `Eliminación permanente de mobiliario (${placaRef}) — Unidades registradas: ${unidades}`,
        });
      } catch (_) { }
    }

    return { ok: true, placa: placaRef };
  },

  // 2.3 Equipos de Electrónica & Instrumentación Reutilizables (SIGA-FMO)
  getEquiposElectronica: async (options = {}) => {
    try {
      const json = await request('/equipos-electronica', options);
      const list = extraerArreglo(json);
      if (Array.isArray(list)) {
        return list;
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase
          .from('equipos_electronica')
          .select('*')
          .order('created_at', { ascending: false });
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query;
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && Array.isArray(data)) {
          return data;
        }
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    return [];
  },

  getSiguientePlacaElectronica: async (prefix = MODULE_CODE_DEFAULTS.equipos_electronica.prefix) => {
    const placa = await getNextAvailableCode('equipos_electronica', 'placa', prefix, {
      minPadding: MODULE_CODE_DEFAULTS.equipos_electronica.minPadding,
    });
    return { code: placa, placa };
  },

  createEquipoElectronica: async (data) => {
    const payload = pickElectronicaPayload(data, true);

    let result = null;
    try {
      const json = await request('/equipos-electronica', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      result = json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      rethrowConfirmedApiConflict(apiErr);
      console.warn('Aviso insert equipos_electronica API, intentando Supabase:', apiErr.message);
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data: inserted, error } = await supabaseWriteSafe(supabase, 'equipos_electronica', 'insert', payload);
        if (error) {
          await resolveDuplicateOnSupabaseInsert({
            tabla: 'equipos_electronica',
            columnaCodigo: 'placa',
            error,
            submittedCode: payload.placa,
            apiErr,
          });
        }
        result = inserted;
      } else {
        throw apiErr;
      }
    }

    // Registrar en auditoría / movimientos (usuario real autenticado)
    try {
      const custodioInfo = payload.responsable ? ` · Custodio: ${payload.responsable}` : '';
      await registrarAuditoria({
        tipo: 'Ingreso',
        elemento: payload.nombre || `Equipo de Electrónica (${payload.placa})`,
        id_referencia: payload.placa,
        cantidad: Number(payload.cantidad) || 1,
        sede: payload.sede || 'Medellín',
        motivo: `Alta de equipo de electrónica (${payload.placa}, ${payload.subcategoria || 'Instrumentación'}) en ${payload.sede || 'Medellín'} · Programa: ${payload.area_asignada || 'Robótica'}${custodioInfo}`,
      });
    } catch (_) { }

    return result || payload;
  },

  updateEquipoElectronica: async (placa, updates, anterior = null) => {
    const targetPlaca = String(placa || updates?.placa || '').trim();
    const patch = pickElectronicaPayload(updates, false);

    let prevRow = anterior;
    if (!prevRow && targetPlaca) {
      try {
        const { supabase } = await import('./supabase');
        if (supabase) {
          let qPrev = supabase.from('equipos_electronica').select('*');
          qPrev = isUuidValue(targetPlaca) ? qPrev.eq('id', targetPlaca) : qPrev.ilike('placa', targetPlaca);
          const { data: foundPrev } = await qPrev.limit(1).maybeSingle();
          if (foundPrev) prevRow = foundPrev;
        }
      } catch (_) { }
    }

    let updatedRow = null;
    try {
      const json = await request(`/equipos-electronica/${encodeURIComponent(targetPlaca)}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      updatedRow = json?.data !== undefined ? json.data : json;
    } catch (apiErr) {
      console.warn('Aviso API update equipos_electronica, intentando Supabase:', apiErr.message);
      const { supabase } = await import('./supabase');
      if (supabase && targetPlaca) {
        const { data: supaData, error } = await supabaseWriteSafe(
          supabase,
          'equipos_electronica',
          'update',
          patch,
          (q) => (isUuidValue(targetPlaca) ? q.eq('id', targetPlaca) : q.ilike('placa', targetPlaca))
        );
        if (error) throw new Error(error.message || apiErr.message);
        if (Array.isArray(supaData) && supaData.length > 0) {
          updatedRow = supaData[0];
        }
      } else {
        throw apiErr;
      }
    }

    // Registrar en auditoría / movimientos con resumen legible de cambios
    try {
      const resumen = buildChangeSummary(prevRow || {}, patch, CAMPOS_CONFIG_ELECTRONICA);
      const placaRef = updatedRow?.placa || prevRow?.placa || targetPlaca;
      await registrarAuditoria({
        tipo: 'Actualización',
        elemento: updatedRow?.nombre || patch.nombre || prevRow?.nombre || `Equipo de Electrónica (${placaRef})`,
        id_referencia: placaRef,
        cantidad: Number(updatedRow?.cantidad ?? patch.cantidad ?? prevRow?.cantidad ?? 1) || 1,
        sede: updatedRow?.sede || patch.sede || prevRow?.sede || 'Medellín',
        motivo: resumen || `Actualización de ficha técnica (${placaRef})`,
      });
    } catch (_) { }

    return updatedRow || { placa: targetPlaca, ...patch };
  },

  deleteEquipoElectronica: async (placa, motivo = 'Eliminación permanente del catálogo', itemMeta = null) => {
    const target = String(itemMeta?.id || placa || '').trim();
    const placaRef = String(placa || itemMeta?.placa || target).trim();
    if (!target) throw new Error('Placa de equipo de electrónica requerida.');

    let deletedOnApi = false;
    try {
      const json = await request(`/equipos-electronica/${encodeURIComponent(placaRef)}`, {
        method: 'DELETE',
        body: JSON.stringify({ motivo }),
      });
      assertApiDeleteConfirmed(json, placaRef, 'equipo de electrónica');
      deletedOnApi = true;
    } catch (apiErr) {
      if (isForeignKeyError(apiErr) || apiErr?.isDeleteUnconfirmed || apiErr?.status === 401 || apiErr?.status === 403) {
        throw new Error(buildDeleteErrorMessage(apiErr, 'equipo de electrónica'));
      }
      console.warn('Aviso API DELETE equipos_electronica, intentando Supabase:', apiErr.message);
    }

    if (!deletedOnApi) {
      const { supabase } = await import('./supabase');
      if (!supabase) {
        throw new Error('No fue posible conectar con la base de datos para eliminar el equipo.');
      }
      let delQuery = supabase.from('equipos_electronica').delete();
      delQuery = isUuidValue(target) ? delQuery.eq('id', target) : delQuery.ilike('placa', placaRef);
      const { data, error } = await delQuery.select();
      assertDeletedRows(data, error, placaRef, 'equipo de electrónica');
    }

    const unidades = Number(itemMeta?.cantidad ?? 1) || 0;
    // El backend ya registra la eliminación en el historial; solo se audita aquí si se borró por Supabase directo
    if (!deletedOnApi) {
      try {
        await registrarAuditoria({
          tipo: 'Baja',
          elemento: itemMeta?.nombre || `Equipo de Electrónica (${placaRef})`,
          id_referencia: placaRef,
          cantidad: Math.max(1, unidades),
          sede: itemMeta?.sede || 'Medellín',
          motivo: `Eliminación permanente de equipo de electrónica (${placaRef}) — Unidades registradas: ${unidades}`,
        });
      } catch (_) { }
    }

    return { ok: true, placa: placaRef };
  },

  deleteElectronica: (...args) => inventoryApi.deleteEquipoElectronica(...args),

  // Eliminación PERMANENTE de activo tecnológico (tabla activos) vía backend Express.
  // El backend bloquea el borrado si el equipo está en campo y registra el movimiento en el historial.
  deleteActivo: async (placaOrId, motivo = 'Eliminación permanente del catálogo') => {
    const target = String(placaOrId || '').trim();
    if (!target) throw new Error('Placa del activo requerida.');
    try {
      const json = await request(`/activos/${encodeURIComponent(target)}`, {
        method: 'DELETE',
        body: JSON.stringify({ motivo }),
      });
      assertApiDeleteConfirmed(json, target, 'activo');
      return json?.data ?? { placa: target };
    } catch (apiErr) {
      throw new Error(buildDeleteErrorMessage(apiErr, 'activo'));
    }
  },

  // 4. Historial Universal y Auditoría
  getHistorial: async (params = {}, options = {}) => {
    let list = [];
    try {
      const qs = new URLSearchParams(params).toString();
      const endpoint = qs ? `/historial?${qs}` : '/historial';
      const json = await request(endpoint, options);
      list = extraerArreglo(json);
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }

    // Complementar directamente con registros de Supabase (historial_movimientos)
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase
          .from('historial_movimientos')
          .select('*')
          .order('fecha', { ascending: false });
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data: supaHist, error: errH } = await query;
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }

        if (!errH && Array.isArray(supaHist) && supaHist.length > 0) {
          const existingKeys = new Set(
            list.map((m) => String(m.id || `${m.tipo}-${m.id_referencia || m.placa_o_id}-${m.fecha}`))
          );
          supaHist.forEach((sh) => {
            const key = String(sh.id || `${sh.tipo}-${sh.id_referencia || sh.codigo || sh.placa_o_id}-${sh.fecha}`);
            if (!existingKeys.has(key)) {
              list.push({
                ...sh,
                id: sh.id,
                tipo: sh.tipo,
                elemento: sh.elemento || sh.elemento_nombre,
                elemento_nombre: sh.elemento || sh.elemento_nombre,
                id_referencia: sh.id_referencia || sh.codigo || sh.placa_o_id,
                placa_o_id: sh.id_referencia || sh.codigo || sh.placa_o_id,
                motivo: sh.motivo || sh.detalles,
                detalles: sh.motivo || sh.detalles,
                fecha: sh.fecha || sh.created_at,
              });
              existingKeys.add(key);
            }
          });
        }
      }
    } catch (_) { }

    return list;
  },

  // 5. Proyectos STEAM
  getProyectos: async () => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const { data, error } = await supabase
          .from('proyectos_steam')
          .select('*')
          .order('nombre', { ascending: true });
        if (!error && Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    } catch (_) { }
    const json = await request('/proyectos');
    return extraerArreglo(json);
  },

  createProyecto: async (data) => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const payload = {
          nombre: data.nombre ? String(data.nombre).trim() : '',
          sede_municipio: data.sede_municipio || data.municipio || 'Medellín',
          descripcion: data.descripcion ? String(data.descripcion).trim() : '',
          programa: data.programa || 'Robótica',
          activo: true,
        };
        const { data: inserted, error } = await supabase
          .from('proyectos_steam')
          .insert([payload])
          .select()
          .single();
        if (!error && inserted) {
          return inserted;
        }
        if (error) {
          console.warn('Aviso insert Supabase proyectos_steam:', error.message);
        }
      }
    } catch (errSup) {
      console.warn('Aviso insert Supabase proyectos_steam:', errSup);
    }
    const json = await request('/proyectos', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return json?.data !== undefined ? json.data : json;
  },

  updateProyecto: async (id, data) => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const payload = {};
        if (data.nombre !== undefined) payload.nombre = String(data.nombre).trim();
        if (data.sede_municipio !== undefined) payload.sede_municipio = data.sede_municipio;
        if (data.municipio !== undefined) payload.sede_municipio = data.municipio;
        if (data.descripcion !== undefined) payload.descripcion = String(data.descripcion).trim();
        if (data.programa !== undefined) payload.programa = data.programa;
        if (data.activo !== undefined) payload.activo = data.activo;

        let query = supabase.from('proyectos_steam').update(payload);
        if (id) {
          query = query.eq('id', id);
        } else if (data.nombre) {
          query = query.eq('nombre', String(data.nombre).trim());
        }
        const { data: updated, error } = await query.select().single();
        if (!error && updated) {
          return updated;
        }
        if (error) {
          console.warn('Aviso update Supabase proyectos_steam:', error.message);
        }
      }
    } catch (errSup) {
      console.warn('Aviso update Supabase proyectos_steam:', errSup);
    }
    try {
      const json = await request(`/proyectos/${id || ''}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      return json?.data !== undefined ? json.data : json;
    } catch (_) {
      return { id, ...data };
    }
  },

  // 5.0 Solicitudes de Inventario (Rol Custodio / Docente / Admin)
  getSolicitudes: async (params = {}) => {
    // 1. Consulta prioritaria al backend Express autenticado (evita bloqueos RLS en solicitudes_compra/inventario)
    try {
      const qs = new URLSearchParams(params).toString();
      const endpoint = qs ? `/solicitudes?${qs}` : '/solicitudes';
      const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
      const token = getAuthToken();
      const res = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (res.status === 401) {
        forceLogout('Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente para continuar.');
        throw new Error('Sesión caducada (401 Unauthorized)');
      }

      if (res.ok) {
        const json = await res.json().catch(() => null);
        const arrayResult = extraerArreglo(json) || [];
        return arrayResult.map((s) => {
          const items = Array.isArray(s.items_solicitud) && s.items_solicitud.length > 0
            ? s.items_solicitud
            : (Array.isArray(s.items) ? s.items : []);
          const fechaRad = s.creado_en || s.fecha_radicado || s.created_at || '';
          return {
            ...s,
            items: items,
            items_solicitud: items,
            tipo: s.tipo_solicitud || s.tipo || '',
            tipo_solicitud: s.tipo_solicitud || s.tipo || '',
            creado_en: fechaRad,
            created_at: fechaRad,
            fecha_radicado: fechaRad ? fechaRad.slice(0, 10) : '',
            motivo_rechazo: s.motivo_rechazo || s.observaciones_admin || s.nota_rechazo || null,
            nota_rechazo: s.nota_rechazo || s.observaciones_admin || s.motivo_rechazo || null,
            observaciones_admin: s.observaciones_admin || s.motivo_rechazo || s.nota_rechazo || null,
          };
        });
      }
    } catch (err) {
      if (err?.message?.includes('401')) throw err;
      console.warn('Endpoint /api/solicitudes no disponible en backend, intentando Supabase:', err.message);
    }

    // 2. Fallback directo con cliente Supabase si Express no está alcanzable
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let dataInventario = [];
        try {
          let { data, error } = await supabase
            .from('solicitudes_inventario')
            .select(`
              *,
              items_solicitud (
                id,
                cantidad,
                item_id,
                nombre_sugerido,
                categoria_sugerida,
                url_compra,
                precio_estimado,
                ingresado_inventario
              )
            `)
            .order('creado_en', { ascending: false });

          if (error) {
            const resAlias = await supabase
              .from('solicitudes_inventario')
              .select(`
                *,
                items:items_solicitud (
                  id,
                  cantidad,
                  item_id,
                  nombre_sugerido,
                  categoria_sugerida,
                  url_compra,
                  precio_estimado,
                  ingresado_inventario
                )
              `)
              .order('creado_en', { ascending: false });
            data = resAlias.data;
            error = resAlias.error;
          }

          if (error) {
            const resPlana = await supabase
              .from('solicitudes_inventario')
              .select('*')
              .order('creado_en', { ascending: false });
            data = resPlana.data;
            error = resPlana.error;

            if (!error && Array.isArray(data) && data.length > 0) {
              const solIds = data.map((s) => s.id);
              const { data: allItems } = await supabase
                .from('items_solicitud')
                .select('*')
                .in('solicitud_id', solIds);

              if (Array.isArray(allItems)) {
                data = data.map((s) => {
                  const its = allItems.filter((it) => String(it.solicitud_id) === String(s.id));
                  return {
                    ...s,
                    items: its,
                    items_solicitud: its,
                  };
                });
              }
            }
          }

          if (!error && Array.isArray(data)) {
            dataInventario = data.map((s) => {
              const items = Array.isArray(s.items_solicitud) && s.items_solicitud.length > 0
                ? s.items_solicitud
                : (Array.isArray(s.items) && s.items.length > 0 ? s.items : []);
              const fechaRad = s.creado_en || s.fecha_radicado || s.created_at || '';
              const rawTipo = String(s.tipo_solicitud || s.tipo || '').toUpperCase().trim();
              const esCompraDetectada =
                rawTipo === 'SUGERENCIA_COMPRA' ||
                rawTipo.includes('COMPRA') ||
                items.some((i) => i.categoria_sugerida || i.url_compra || i.nombre_sugerido) ||
                (s.motivo && (s.motivo.toLowerCase().includes('compra') || s.motivo.toLowerCase().includes('bater') || s.motivo.toLowerCase().includes('lipo')));
              const tipoFinalNormalizado = esCompraDetectada
                ? 'SUGERENCIA_COMPRA'
                : (rawTipo.includes('CONSUMIB') ? 'CONSUMIBLES' : 'PRESTAMO_EQUIPO');

              return {
                ...s,
                items: items,
                items_solicitud: items,
                tipo: tipoFinalNormalizado,
                tipo_solicitud: tipoFinalNormalizado,
                creado_en: fechaRad,
                created_at: fechaRad,
                fecha_radicado: fechaRad ? fechaRad.slice(0, 10) : '',
                motivo_rechazo: s.motivo_rechazo || s.observaciones_admin || null,
                nota_rechazo: s.nota_rechazo || s.observaciones_admin || null,
                observaciones_admin: s.observaciones_admin || s.motivo_rechazo || null,
              };
            });
          }
        } catch (errInv) {
          console.warn('Aviso consulta solicitudes_inventario:', errInv.message);
        }

        // B. Consultar solicitudes_compra vía backend si disponible
        let dataCompras = [];
        try {
          dataCompras = await inventoryApi.getSolicitudesCompra();
        } catch (errComp) {
          console.warn('Aviso consulta solicitudes_compra en getSolicitudes:', errComp.message);
        }

        const combinadas = [...dataInventario, ...(Array.isArray(dataCompras) ? dataCompras : [])].sort((a, b) => {
          const tA = a.creado_en ? new Date(a.creado_en).getTime() : 0;
          const tB = b.creado_en ? new Date(b.creado_en).getTime() : 0;
          return tB - tA;
        });

        return combinadas;
      }
    } catch (e) {
      console.warn('Aviso Supabase solicitudes fallback:', e.message);
    }

    return [];
  },

  createSolicitud: async (data) => {
    const rawItems = data.items || data.items_solicitud || [];
    const itemsList = Array.isArray(rawItems) ? rawItems : [];
    const rawTipo = String(data.tipo_solicitud || data.tipo || data.tipoSolicitud || '').toUpperCase().trim();
    const esCompraReq =
      rawTipo === 'SUGERENCIA_COMPRA' ||
      rawTipo === 'COMPRA' ||
      rawTipo.includes('COMPRA') ||
      itemsList.some((i) => i.categoria_sugerida || i.url_compra || i.nombre_sugerido || String(i.tipo_item || '').toLowerCase() === 'compra') ||
      (String(data.motivo || data.justificacion || '').toLowerCase().includes('compra'));
    const esConsumibleReq = !esCompraReq && rawTipo.includes('CONSUMIB');
    const tipoSolicitudFinal = esCompraReq
      ? 'SUGERENCIA_COMPRA'
      : (esConsumibleReq ? 'CONSUMIBLES' : 'PRESTAMO_EQUIPO');

    // Normalizar payload antes de enviar por cualquier canal
    const payloadNormalizado = {
      ...data,
      tipo_solicitud: tipoSolicitudFinal,
      tipo: tipoSolicitudFinal,
      tipoSolicitud: tipoSolicitudFinal,
      items: itemsList.map((it) => {
        const catDestino = String(it.categoria_sugerida || it.categoria || it.categoria_destino || '').toLowerCase().trim();
        const categoriaFinal = esCompraReq
          ? (catDestino.includes('electron') || catDestino.includes('electrónica') ? 'electronica' : (catDestino.includes('pape') ? 'papeleria' : 'consumibles'))
          : null;
        return {
          ...it,
          tipo_item: esCompraReq ? 'compra' : (it.tipo_item || (esConsumibleReq ? 'consumible' : 'equipo')),
          nombre_item: it.nombre_item || it.nombre_sugerido || it.nombre || 'Artículo',
          nombre_sugerido: it.nombre_sugerido || (esCompraReq ? (it.nombre_item || it.nombre) : null),
          categoria_sugerida: categoriaFinal,
          url_compra: it.url_compra || it.url || it.link_compra || null,
          precio_estimado: Number(it.precio_estimado) || Number(it.precio) || 0,
        };
      }),
    };

    // Si es sugerencia de compra, registrar vía backend Express autenticado (/api/solicitudes-compra)
    if (esCompraReq) {
      const comprasPayload = itemsList.map((it) => {
        const catDestino = String(it.categoria_sugerida || it.categoria || it.categoria_destino || '').toLowerCase().trim();
        return {
          usuario_id: data.usuario_id || null,
          usuario_nombre: data.usuario_nombre || 'Docente / Custodio',
          sede: data.sede || 'Medellín',
          categoria_destino: catDestino === 'papeleria' ? 'papeleria' : (catDestino.includes('electron') ? 'electronica' : 'consumibles'),
          nombre_producto: it.nombre_sugerido || it.nombre_item || it.nombre || 'Producto sugerido',
          url_compra: it.url_compra || it.url || it.link_compra || null,
          cantidad: Number(it.cantidad) || 1,
          precio_estimado: Number(it.precio_estimado) || Number(it.precio) || 0,
          fecha_requerida: data.fecha_devolucion_estimada || data.fecha_requerida || null,
          justificacion: data.motivo || data.justificacion || 'Sugerencia de compra',
          prioridad: data.prioridad || 'Media',
          estado: data.estado || 'Pendiente',
          ingresado_inventario: false,
          creado_en: data.creado_en || new Date().toISOString(),
        };
      });

      const createdCompras = await inventoryApi.createSolicitudesCompra(comprasPayload);
      return {
        status: 201,
        data: createdCompras[0],
      };
    }

    // 1. Inserción directa en Supabase PRIMERO (garantiza persistencia exacta sin intermediarios)
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const solPayload = {
          usuario_id: data.usuario_id || null,
          usuario_nombre: data.usuario_nombre || 'Docente / Custodio',
          sede: data.sede || 'Medellín',
          tipo_solicitud: tipoSolicitudFinal,
          proyecto_steam_id: data.proyecto_steam_id || null,
          motivo: data.motivo || data.justificacion || 'Sin motivo',
          justificacion: data.justificacion || data.motivo || null,
          fecha_devolucion_estimada: data.fecha_devolucion_estimada || data.fecha_devolucion || null,
          estado: data.estado || 'PENDIENTE',
          observaciones_admin: data.observaciones_admin || null,
          creado_en: data.creado_en || new Date().toISOString(),
        };

        console.log('PAYLOAD ENVIADO:', solPayload, payloadNormalizado.items);
        const { data: solCreated, error: solErr } = await supabase
          .from('solicitudes_inventario')
          .insert(solPayload)
          .select()
          .single();

        if (solErr) throw solErr;

        let itemsFinal = [];
        if (payloadNormalizado.items.length > 0) {
          const itemsPayload = payloadNormalizado.items.map((it) => ({
            solicitud_id: solCreated.id,
            tipo_item: it.tipo_item,
            item_id: it.item_id || null,
            nombre_item: it.nombre_item,
            cantidad: parseInt(it.cantidad, 10) || 1,
            nombre_sugerido: it.nombre_sugerido,
            categoria_sugerida: it.categoria_sugerida,
            url_compra: it.url_compra,
            precio_estimado: it.precio_estimado,
            ingresado_inventario: Boolean(it.ingresado_inventario),
          }));

          const { data: itemsCreated, error: itemsErr } = await supabase
            .from('items_solicitud')
            .insert(itemsPayload)
            .select();

          if (!itemsErr && itemsCreated) {
            itemsFinal = itemsCreated;
          } else {
            console.error('Error insertando items_solicitud en Supabase:', itemsErr);
            itemsFinal = itemsPayload;
          }
        }

        const solicitudCompleta = {
          ...solCreated,
          tipo: tipoSolicitudFinal,
          tipo_solicitud: tipoSolicitudFinal,
          items: itemsFinal,
          items_solicitud: itemsFinal,
        };

        return {
          status: 201,
          data: solicitudCompleta,
        };
      }
    } catch (supErr) {
      console.warn('Inserción directa a Supabase falló, intentando backend REST:', supErr.message);
    }

    // 2. Fallback secundario a REST
    const sessionCheck = validateActiveSession();
    if (!sessionCheck.isValid) {
      forceLogout(sessionCheck.message);
      throw new Error('Operación bloqueada: Sesión caducada por inactividad o token vencido.');
    }

    const url = `${API_BASE}/solicitudes`;
    const token = getAuthToken();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payloadNormalizado),
    });

    if (res.status === 401) {
      forceLogout('Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente para continuar.');
      throw new Error('Sesión caducada (401 Unauthorized)');
    }

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(json?.error || json?.message || `Error HTTP ${res.status} al registrar solicitud.`);
    }

    let createdData = json?.data !== undefined ? json.data : json;
    if (createdData && typeof createdData === 'object') {
      createdData.tipo_solicitud = tipoSolicitudFinal;
      createdData.tipo = tipoSolicitudFinal;
    }

    return {
      status: res.status,
      data: createdData,
    };
  },

  updateSolicitud: async (id, patch) => {
    let apiSuccess = null;
    try {
      const json = await request(`/solicitudes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      apiSuccess = json?.data !== undefined ? json.data : json;
    } catch (err) {
      const jsonPut = await request(`/solicitudes/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      apiSuccess = jsonPut?.data !== undefined ? jsonPut.data : jsonPut;
    }

    // Actualizar también en Supabase si está disponible
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        await supabase
          .from('solicitudes_inventario')
          .update(patch)
          .eq('id', id);
      }
    } catch (e) {
      console.warn('Aviso updateSolicitud Supabase:', e.message);
    }

    return apiSuccess || { id, ...patch };
  },

  ingresarArticuloInventario: async (datos) => {
    const json = await request('/solicitudes/ingreso-inventario', {
      method: 'POST',
      body: JSON.stringify(datos),
    });
    if (!json?.success) {
      throw new Error(json?.error || 'No se pudo ingresar el artículo al inventario en el backend.');
    }
    return json;
  },

  rechazarSolicitud: async (id, motivo = 'Rechazado por administración') => {
    const payload = {
      estado: 'RECHAZADA',
      motivo: motivo.trim() || 'Rechazado por administración',
      observaciones_admin: motivo.trim() || 'Rechazado por administración',
      fecha_resolucion: new Date().toISOString(),
    };

    let apiSuccess = null;
    // Intentar endpoint dedicado si existe
    try {
      const json = await request(`/solicitudes/${encodeURIComponent(id)}/rechazar`, {
        method: 'PATCH',
        body: JSON.stringify({ motivo: payload.motivo, observaciones_admin: payload.observaciones_admin }),
      });
      apiSuccess = json?.data !== undefined ? json.data : json;
    } catch {
      apiSuccess = await inventoryApi.updateSolicitud(id, payload);
    }

    return apiSuccess || { id, ...payload };
  },

  // 5.1 Sedes y Municipios
  getSedes: async (options = {}) => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        let query = supabase
          .from('sedes')
          .select('*')
          .order('nombre', { ascending: true });
        if (options?.signal && typeof query.abortSignal === 'function') {
          query = query.abortSignal(options.signal);
        }
        const { data, error } = await query;
        if (options?.signal?.aborted) {
          const abortErr = new Error('Consulta cancelada');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (!error && Array.isArray(data) && data.length > 0) {
          const seen = new Set();
          const unicas = [];
          for (const s of data) {
            if (s.activo === false) continue;
            const norm = (s.nombre || '').trim().toLowerCase();
            if (!norm || seen.has(norm)) continue;
            seen.add(norm);
            unicas.push(s);
          }
          return unicas;
        }
      }
    } catch (err) {
      if (options?.signal?.aborted || err?.name === 'AbortError') throw err;
    }
    const json = await request('/sedes', options);
    return extraerArreglo(json);
  },

  createSede: async (data) => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const payload = {
          nombre: data.nombre ? String(data.nombre).trim() : '',
          municipio: data.municipio ? String(data.municipio).trim() : (data.nombre ? String(data.nombre).trim() : null),
          direccion: data.direccion ? String(data.direccion).trim() : null,
          activo: data.activo !== undefined ? data.activo : true,
        };
        const { data: inserted, error } = await supabase
          .from('sedes')
          .insert([payload])
          .select()
          .single();
        if (!error && inserted) {
          return inserted;
        }
        if (error) {
          console.warn('Aviso insert Supabase sedes:', error.message);
        }
      }
    } catch (errSup) {
      console.warn('Aviso insert Supabase sedes:', errSup);
    }
    const json = await request('/sedes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return json?.data !== undefined ? json.data : json;
  },

  updateSede: async (idOrNombre, data) => {
    try {
      const { supabase } = await import('./supabase');
      if (supabase) {
        const payload = {};
        if (data.nombre !== undefined) payload.nombre = String(data.nombre).trim();
        if (data.municipio !== undefined) payload.municipio = data.municipio ? String(data.municipio).trim() : null;
        if (data.direccion !== undefined) payload.direccion = data.direccion ? String(data.direccion).trim() : null;
        if (data.activo !== undefined) payload.activo = data.activo;

        let query = supabase.from('sedes').update(payload);
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(idOrNombre));
        if (isUUID) {
          query = query.eq('id', idOrNombre);
        } else {
          query = query.eq('nombre', String(idOrNombre).trim());
        }
        const { data: updated, error } = await query.select().single();
        if (!error && updated) {
          return updated;
        }
        if (error) {
          console.warn('Aviso update Supabase sedes:', error.message);
        }
      }
    } catch (errSup) {
      console.warn('Aviso update Supabase sedes:', errSup);
    }
    const json = await request(`/sedes/${encodeURIComponent(idOrNombre || '')}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return json?.data !== undefined ? json.data : json;
  },

  // 6. Usuarios y Perfiles
  getUsuarios: async () => {
    const json = await request('/usuarios');
    return extraerArreglo(json);
  },

  createUsuario: async (data) => {
    const json = await request('/usuarios', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return json;
  },

  updateUsuario: async (id, data) => {
    const json = await request(`/usuarios/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return json;
  },

  // Compatibilidad genérica directa con endpoints de la API
  getAll: async () => {
    const json = await request('/consumibles');
    return extraerArreglo(json);
  },

  get: async (id) => {
    // Si parece una placa de activo
    try {
      const activo = await request(`/activos/${encodeURIComponent(id)}`);
      const dataActivo = activo?.data !== undefined ? activo.data : activo;
      if (dataActivo) return dataActivo;
    } catch {
      // continuar a consumibles
    }
    const consumibles = await request('/consumibles');
    const list = extraerArreglo(consumibles);
    const found = list.find((c) => String(c.id || c.codigo || '') === String(id));
    if (!found) throw new Error(`Elemento con ID ${id} no encontrado`);
    return found;
  },

  create: async (data) => {
    if (data.itemType === 'equipo' || data.placa) {
      return inventoryApi.createActivo(data);
    }
    if (data.itemType === 'papeleria' || data.categoria === 'Papelería' || String(data.id || '').toLowerCase().startsWith('pape')) {
      return inventoryApi.createPapeleria(data);
    }
    return inventoryApi.createConsumible(data);
  },

  update: async (id, patch) => {
    if (!id) return patch;
    const targetId = String(id).trim();
    const idLower = targetId.toLowerCase();

    if (patch?.itemType === 'mobiliario' || idLower.startsWith('mob-')) {
      return inventoryApi.updateMobiliario(targetId, patch);
    }
    if (patch?.itemType === 'electronica' || idLower.startsWith('ele-')) {
      return inventoryApi.updateEquipoElectronica(targetId, patch);
    }

    // Guardar en cache local persistente para resistencia inmediata
    const areaVal = patch.area || patch.area_asignada;
    if (typeof window !== 'undefined' && areaVal) {
      try {
        const customAreas = JSON.parse(localStorage.getItem('siga_custom_areas') || '{}');
        customAreas[targetId] = areaVal;
        localStorage.setItem('siga_custom_areas', JSON.stringify(customAreas));
      } catch (_) { }
    }

    if (idLower.startsWith('pape') || patch?.itemType === 'papeleria' || patch?.tipo_inventario === 'papeleria') {
      return inventoryApi.updatePapeleria(targetId, patch);
    }

    const cleanConsumible = pickConsumiblePayload(patch);
    // La foto (imagen_url) la guarda solo el backend: así puede borrar del bucket la foto anterior
    const { imagen_url: _imagenConsumible, ...cleanConsumibleSb } = cleanConsumible;
    const { imagen_url: _imagenPatch, ...patchSb } = patch || {};

    // Actualizar en Supabase de forma segura filtrando estrictamente por id único
    try {
      const { supabase } = await import('./supabase');
      if (supabase && targetId) {
        if (idLower.startsWith('rob')) {
          await supabaseWriteSafe(supabase, 'consumibles', 'update', cleanConsumibleSb, (q) => q.eq('id', targetId));
        } else {
          await supabaseWriteSafe(supabase, 'equipos', 'update', patchSb, (q) => q.eq('id', targetId));
          await supabaseWriteSafe(supabase, 'activos', 'update', patchSb, (q) => q.eq('id', targetId));
        }
      }
    } catch (sbE) {
      console.warn('Aviso Supabase inventoryApi.update:', sbE?.message);
    }

    // Actualizar consumible o activo con token de autorización
    const json = await request(`/consumibles/${encodeURIComponent(targetId)}`, {
      method: 'PUT',
      body: JSON.stringify(cleanConsumible),
    }).catch(async () => {
      return await request(`/activos/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    });
    return json?.data || cleanConsumible;
  },

  remove: async (id) => {
    const json = await request(`/consumibles/${id}`, {
      method: 'DELETE',
    }).catch(async () => {
      return await request(`/activos/${id}`, {
        method: 'DELETE',
      });
    });
    return json?.data;
  },

  // 11.1 Métodos Dedicados para Gestión de Compras vía Backend Express autenticado (siga_token)
  getSolicitudesCompra: async (options = {}) => {
    const json = await request('/solicitudes-compra', options);
    return extraerArreglo(json);
  },

  createSolicitudesCompra: async (registros) => {
    const arr = Array.isArray(registros) ? registros : [registros];

    // Sanitizar y mapear estrictamente los campos hacia Express PostgreSQL
    const sanitized = arr.map((r) => {
      const cant = Number(r.cantidad || r.cantidad_solicitada) || 1;
      const nowIso = new Date().toISOString();
      const cat = r.categoria_destino || r.categoria || r.categoria_sugerida || 'consumibles';

      const payload = {
        usuario_id: r.usuario_id ? String(r.usuario_id).trim() : null,
        usuario_nombre: r.usuario_nombre || r.solicitante_nombre || 'Docente FMO',
        solicitante_nombre: r.solicitante_nombre || r.usuario_nombre || 'Docente FMO',
        solicitante_documento: r.solicitante_documento ? String(r.solicitante_documento).trim() : '',
        solicitante_correo: r.solicitante_correo || r.email || '',
        solicitante_telefono: r.solicitante_telefono || r.telefono || '',
        sede: r.sede || r.sede_destino || 'Medellín',
        sede_destino: r.sede_destino || r.sede || 'Medellín',
        proyecto_steam: r.proyecto_steam || r.proyecto_steam_id || 'Robótica',
        proyecto_steam_id: r.proyecto_steam_id || r.proyecto_steam || 'Robótica',
        categoria_destino: cat,
        categoria: cat,
        nombre_producto: r.nombre_producto || r.nombre || r.justificacion || 'Producto sugerido',
        url_compra: r.url_compra || '',
        cantidad: cant,
        cantidad_solicitada: cant,
        cantidad_aprobada: r.cantidad_aprobada !== undefined ? Number(r.cantidad_aprobada) : cant,
        precio_estimado: Number(r.precio_estimado) || 0,
        valor_estimado_compra: Number(r.valor_estimado_compra) || (Number(r.precio_estimado || 0) * cant),
        fecha_requerida: r.fecha_requerida || null,
        justificacion: r.justificacion || r.motivo || '',
        prioridad: r.prioridad || 'Media',
        estado: r.estado || 'Pendiente',
        ingresado_inventario: Boolean(r.ingresado_inventario),
        items: Array.isArray(r.items) ? r.items : (Array.isArray(r.items_solicitud) ? r.items_solicitud : []),
        creado_en: r.creado_en || r.created_at || nowIso,
        created_at: r.created_at || r.creado_en || nowIso,
      };

      if (r.radicado) payload.radicado = r.radicado;
      return payload;
    });

    const json = await request('/solicitudes-compra', {
      method: 'POST',
      body: JSON.stringify({ registros: sanitized }),
    });
    const createdList = extraerArreglo(json);
    if (!createdList || createdList.length === 0) {
      throw new Error(json?.error || 'El servidor no devolvió el registro creado en PostgreSQL.');
    }
    notifyComprasSyncChannel({ action: 'created', id: createdList[0]?.id || null });
    return createdList;
  },

  updateSolicitudCompra: async (id, patch) => {
    const rawId = String(id || '').trim();
    const uuidMatch = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    const targetId = uuidMatch ? uuidMatch[0] : rawId;

    if (!targetId) {
      throw new Error('Identificador inválido para actualizar la solicitud de compra.');
    }

    const json = await request(`/solicitudes-compra/${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });

    const updated = json?.data !== undefined ? json.data : json;
    if (!updated || !updated.id) {
      throw new Error(json?.error || `No se recibió confirmación actualizada para la solicitud ${targetId}.`);
    }
    notifyComprasSyncChannel({ action: 'updated', id: updated.id || targetId });
    return updated;
  },

  ingresarCompraInventario: async (id, datos = {}) => {
    const rawId = String(id || '').trim();
    const uuidMatch = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    const targetId = uuidMatch ? uuidMatch[0] : rawId;

    if (!targetId) {
      throw new Error('Identificador inválido para ingresar la compra al inventario.');
    }

    const json = await request(`/solicitudes-compra/${encodeURIComponent(targetId)}/ingresar-inventario`, {
      method: 'POST',
      body: JSON.stringify(datos),
    });

    if (!json?.success) {
      throw new Error(json?.error || 'No se pudo completar el ingreso al inventario en el backend.');
    }
    notifyComprasSyncChannel({ action: 'ingresado_inventario', id: targetId });
    return json;
  },

  deleteSolicitudCompra: async (id) => {
    const rawId = String(id || '').trim();
    const uuidMatch = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    const targetId = uuidMatch ? uuidMatch[0] : rawId;

    if (!targetId) {
      throw new Error('Identificador inválido para eliminar la solicitud de compra.');
    }

    const json = await request(`/solicitudes-compra/${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
    });

    notifyComprasSyncChannel({ action: 'deleted', id: targetId });
    return json;
  },

  // 12. KPIs y Métricas Ligeras del Dashboard (< 2s, conteo en servidor)
  getDashboardKPIs: async () => {
    try {
      const json = await request('/dashboard/kpis');
      return json?.data !== undefined ? json.data : json;
    } catch (err) {
      console.warn('Fallback al consultar /dashboard/kpis:', err.message);
      return null;
    }
  },
};

export default inventoryApi;
