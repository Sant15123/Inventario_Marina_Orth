/**
 * UTILITARIOS DE AUDITORÍA Y RESUMEN DE CAMBIOS (SIGA-FMO)
 * Funciones puras para resolver el usuario autenticado en sesión
 * y construir resúmenes legibles en español al actualizar registros.
 */

export const TECHNICAL_AUDIT_FIELDS = new Set([
  'id',
  'dbId',
  'created_at',
  'updated_at',
  '__tipo',
  'itemType',
]);

export const GENERIC_RESPONSABLES = new Set([
  '',
  'administrador',
  'sistema',
  'sistema / administrador',
  'admin',
  'administrador fmo',
  'bodega central',
  'registro inicial',
  'sin asignar',
]);

const CUSTODIO_PRESERVED_KEYWORDS = ['prestamo', 'devolucion', 'entrega', 'salida'];

const normalizePlain = (val) =>
  String(val ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/**
 * Indica si un nombre de responsable corresponde a un valor genérico o vacío.
 */
export function isGenericResponsable(val) {
  return GENERIC_RESPONSABLES.has(normalizePlain(val));
}

/**
 * Indica si el tipo de movimiento debe preservar el nombre del custodio/receptor
 * en lugar de reemplazarlo por el usuario administrador/operador autenticado.
 */
export function isCustodioPreservedType(tipo) {
  const norm = normalizePlain(tipo);
  return CUSTODIO_PRESERVED_KEYWORDS.some((kw) => norm.includes(kw));
}

const decodeJwtPayload = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    if (typeof atob === 'function') {
      const bin = atob(base64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const jsonStr =
        typeof TextDecoder !== 'undefined'
          ? new TextDecoder('utf-8').decode(bytes)
          : decodeURIComponent(escape(bin));
      return JSON.parse(jsonStr);
    }
    return JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
  } catch {
    return null;
  }
};

/**
 * Resuelve el usuario autenticado actual desde almacenamiento de sesión local.
 * Prioriza `nombre_completo || nombre || name || email` y usa `'Bodega Central'`
 * únicamente como fallback cuando no hay sesión activa.
 */
export function resolveCurrentUserAuditoria() {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { nombre: 'Bodega Central', documento: null, hasSession: false };
  }

  let userObj = null;
  try {
    const rawUser =
      window.localStorage.getItem('siga_current_user') ||
      window.localStorage.getItem('siga_user');
    if (rawUser) {
      userObj = JSON.parse(rawUser);
    }
  } catch {
    userObj = null;
  }

  let tokenPayload = null;
  if (!userObj || (!userObj.nombre_completo && !userObj.nombre && !userObj.email)) {
    try {
      const token = window.localStorage.getItem('siga_token');
      if (token) {
        tokenPayload = decodeJwtPayload(token);
      }
    } catch {
      tokenPayload = null;
    }
  }

  const source = userObj && (userObj.nombre_completo || userObj.nombre || userObj.name || userObj.email)
    ? userObj
    : tokenPayload;

  if (!source || typeof source !== 'object') {
    return { nombre: 'Bodega Central', documento: null, hasSession: false };
  }

  const nombre = String(
    source.nombre_completo || source.nombre || source.name || source.email || ''
  ).trim();

  const doc = String(
    userObj?.documento ?? tokenPayload?.documento ?? source.documento ?? ''
  ).trim();

  if (!nombre) {
    return { nombre: 'Bodega Central', documento: doc || null, hasSession: false };
  }

  return {
    nombre,
    documento: doc || null,
    hasSession: true,
  };
}

const getFirstDefinedKey = (obj, keys) => {
  if (!obj || typeof obj !== 'object') return { found: false, value: undefined };
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
      return { found: true, value: obj[k] };
    }
  }
  return { found: false, value: undefined };
};

const getFirstMeaningfulValue = (obj, keys) => {
  if (!obj || typeof obj !== 'object') return null;
  let fallback = null;
  let hasAny = false;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
      const v = obj[k];
      if (!hasAny) {
        fallback = v;
        hasAny = true;
      }
      if (v !== null && String(v).trim() !== '') {
        return v;
      }
    }
  }
  return fallback;
};

const normalizeFieldValue = (val, type = 'text') => {
  if (type === 'image') {
    // Solo importa si hay o no foto y cuál es; la URL nunca se escribe en el historial
    if (val === null || val === undefined) return '';
    return String(val).trim();
  }

  if (type === 'boolean') {
    if (val === null || val === undefined || val === '') return false;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      return s === 'true' || s === '1' || s === 'si' || s === 'sí';
    }
    return Boolean(val);
  }

  if (type === 'number' || type === 'currency') {
    if (val === null || val === undefined || String(val).trim() === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  if (val === null || val === undefined) return '';
  const str = String(val).trim().replace(/\s+/g, ' ');
  if (!str) return '';

  if (type === 'date') {
    const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
    return isoMatch ? isoMatch[1] : str;
  }

  return str;
};

const formatCurrencyValue = (val) => {
  if (val === null || val === undefined) return 'Sin valor';
  return `$${Number(val).toLocaleString('es-CO')}`;
};

const formatFieldChange = (cfg, normPrev, normNext) => {
  const type = cfg.type || 'text';
  if (type === 'longtext') {
    return cfg.updatedLabel || `${cfg.label} actualizada`;
  }
  if (type === 'image') {
    if (!normPrev && normNext) return `${cfg.label}: agregada`;
    if (normPrev && !normNext) return `${cfg.label}: eliminada`;
    return `${cfg.label}: actualizada`;
  }
  if (type === 'number') {
    return `${cfg.label}: ${normPrev ?? 0} → ${normNext ?? 0}`;
  }
  if (type === 'currency') {
    return `${cfg.label}: ${formatCurrencyValue(normPrev)} → ${formatCurrencyValue(normNext)}`;
  }
  if (type === 'boolean') {
    return `${cfg.label}: ${normPrev ? 'Sí' : 'No'} → ${normNext ? 'Sí' : 'No'}`;
  }
  const prevDisplay = normPrev ? `"${normPrev}"` : 'Sin dato';
  const nextDisplay = normNext ? `"${normNext}"` : 'Sin dato';
  return `${cfg.label}: ${prevDisplay} → ${nextDisplay}`;
};

/**
 * Compara el estado previo de un registro con los nuevos valores enviados y genera
 * un resumen legible en español de los campos que realmente cambiaron.
 *
 * @param {Object} anterior - Registro previo antes de editar
 * @param {Object} nuevo - Nuevos valores / payload enviado
 * @param {Array<{key: string, keys?: string[], label: string, type?: string, updatedLabel?: string}>} camposConfig
 * @returns {string} Resumen formateado o '' si no hay cambios detectados
 */
export function buildChangeSummary(anterior = {}, nuevo = {}, camposConfig = []) {
  if (!nuevo || typeof nuevo !== 'object' || !Array.isArray(camposConfig)) {
    return '';
  }

  const prevObj = anterior && typeof anterior === 'object' ? anterior : {};
  const changes = [];

  for (const cfg of camposConfig) {
    if (!cfg || !cfg.key || TECHNICAL_AUDIT_FIELDS.has(cfg.key)) continue;
    const keys = Array.isArray(cfg.keys) && cfg.keys.length > 0 ? cfg.keys : [cfg.key];
    if (keys.every((k) => TECHNICAL_AUDIT_FIELDS.has(k))) continue;

    // Omitir campos no presentes en el payload parcial de actualización
    const nextLookup = getFirstDefinedKey(nuevo, keys);
    if (!nextLookup.found) continue;

    const rawPrev = getFirstMeaningfulValue(prevObj, keys);
    const rawNext = getFirstMeaningfulValue(nuevo, keys);

    const type = cfg.type || 'text';
    const normPrev = normalizeFieldValue(rawPrev, type);
    const normNext = normalizeFieldValue(rawNext, type);

    if (normPrev === normNext) continue;

    changes.push(formatFieldChange(cfg, normPrev, normNext));
  }

  if (changes.length === 0) return '';
  if (changes.length <= 3) return changes.join(' · ');

  const extra = changes.length - 3;
  return `${changes.slice(0, 3).join(' · ')} (+${extra} ${extra === 1 ? 'cambio más' : 'cambios más'})`;
}

export const CAMPOS_CONFIG_ACTIVOS = [
  { key: 'imagen_url', label: 'Imagen', type: 'image' },
  { key: 'nombre', label: 'Nombre' },
  { key: 'marca', label: 'Marca' },
  { key: 'modelo', label: 'Modelo' },
  { key: 'serial', label: 'Serial' },
  { key: 'categoria', label: 'Categoría' },
  { key: 'area_asignada', keys: ['area_asignada', 'area'], label: 'Programa FMO' },
  { key: 'sede', label: 'Sede' },
  { key: 'ubicacion', label: 'Ubicación' },
  { key: 'ubicacion_estante', label: 'Estante / Espacio' },
  { key: 'estado', label: 'Estado' },
  { key: 'condicion', label: 'Condición' },
  { key: 'responsable', keys: ['responsable', 'custodio'], label: 'Custodio' },
  { key: 'proveedor', label: 'Proveedor' },
  { key: 'valor_compra', keys: ['valor_compra', 'valor_estimado', 'valor_total'], label: 'Valor de compra', type: 'currency' },
  { key: 'fecha_compra', keys: ['fecha_compra', 'fecha_adquisicion'], label: 'Fecha de compra', type: 'date' },
  { key: 'fecha_vencimiento_garantia', label: 'Garantía', type: 'date' },
  { key: 'en_contabilidad', label: 'En contabilidad', type: 'boolean' },
  { key: 'descripcion', label: 'Descripción', type: 'longtext', updatedLabel: 'Descripción actualizada' },
  { key: 'observaciones', label: 'Observaciones', type: 'longtext', updatedLabel: 'Observaciones actualizadas' },
];

export const CAMPOS_CONFIG_ELECTRONICA = [
  { key: 'imagen_url', label: 'Imagen', type: 'image' },
  { key: 'nombre', label: 'Nombre' },
  { key: 'subcategoria', label: 'Subcategoría' },
  { key: 'marca', label: 'Marca' },
  { key: 'modelo', label: 'Modelo' },
  { key: 'serial', label: 'Serial' },
  { key: 'cantidad', label: 'Cantidad', type: 'number' },
  { key: 'condicion', label: 'Condición' },
  { key: 'estado', label: 'Estado' },
  { key: 'area_asignada', keys: ['area_asignada', 'area'], label: 'Programa FMO' },
  { key: 'sede', label: 'Sede' },
  { key: 'ubicacion', label: 'Ubicación' },
  { key: 'responsable', label: 'Custodio' },
  { key: 'fecha_adquisicion', label: 'Fecha de adquisición', type: 'date' },
  { key: 'valor_estimado', label: 'Valor estimado', type: 'currency' },
  { key: 'observaciones', label: 'Observaciones', type: 'longtext', updatedLabel: 'Observaciones actualizadas' },
];

export const CAMPOS_CONFIG_CONSUMIBLES = [
  { key: 'imagen_url', label: 'Imagen', type: 'image' },
  { key: 'material', keys: ['material', 'name'], label: 'Nombre' },
  { key: 'categoria', keys: ['categoria', 'category'], label: 'Categoría' },
  { key: 'disponible', keys: ['disponible', 'quantity'], label: 'Disponible', type: 'number' },
  { key: 'minimo', keys: ['minimo', 'minStock'], label: 'Stock mínimo', type: 'number' },
  { key: 'ubicacion', keys: ['ubicacion', 'location'], label: 'Sede / Ubicación' },
  { key: 'ubicacion_estante', keys: ['ubicacion_estante', 'caja'], label: 'Ubicación' },
  { key: 'estado', label: 'Estado' },
  { key: 'condicion', label: 'Condición' },
  { key: 'area', keys: ['area', 'area_asignada'], label: 'Programa FMO' },
  { key: 'valor_compra', keys: ['valor_compra', 'valor_unitario'], label: 'Valor de compra', type: 'currency' },
  { key: 'fecha_compra', label: 'Fecha de compra', type: 'date' },
  { key: 'fecha_vencimiento_garantia', keys: ['fecha_vencimiento_garantia', 'garantia'], label: 'Garantía', type: 'date' },
  { key: 'descripcion', keys: ['descripcion', 'description'], label: 'Descripción', type: 'longtext', updatedLabel: 'Descripción actualizada' },
  { key: 'caracteristicas', label: 'Características', type: 'longtext', updatedLabel: 'Características actualizadas' },
  { key: 'observaciones', keys: ['observaciones', 'notas'], label: 'Observaciones', type: 'longtext', updatedLabel: 'Observaciones actualizadas' },
];

export const CAMPOS_CONFIG_MOBILIARIO = [
  { key: 'imagen_url', label: 'Imagen', type: 'image' },
  { key: 'nombre', label: 'Nombre' },
  { key: 'categoria', label: 'Categoría' },
  { key: 'sede', label: 'Sede' },
  { key: 'ubicacion_especifica', keys: ['ubicacion_especifica', 'ubicacion'], label: 'Ubicación' },
  { key: 'material', label: 'Material' },
  { key: 'color', label: 'Color' },
  { key: 'dimensiones', label: 'Dimensiones' },
  { key: 'estado_conservacion', keys: ['estado_conservacion', 'condicion_fisica'], label: 'Estado' },
  { key: 'cantidad', keys: ['cantidad', 'disponible'], label: 'Cantidad', type: 'number' },
  { key: 'fecha_adquisicion', label: 'Fecha de adquisición', type: 'date' },
  { key: 'proveedor_origen', keys: ['proveedor_origen', 'proveedor'], label: 'Proveedor' },
  { key: 'en_contabilidad', label: 'En contabilidad', type: 'boolean' },
  { key: 'observaciones', label: 'Observaciones', type: 'longtext', updatedLabel: 'Observaciones actualizadas' },
];
