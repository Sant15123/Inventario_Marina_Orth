export const STOCK_ESTADOS = Object.freeze({
  AGOTADO: 'agotado',
  BAJO: 'bajo',
  OPTIMO: 'optimo',
});

export const STOCK_FILTER_VALUES = Object.freeze({
  TODOS: 'todos',
  AGOTADO: 'agotado',
  BAJO: 'bajo',
  OPTIMO: 'optimo',
});

export const STOCK_DEFAULTS = Object.freeze({
  consumibles: Object.freeze({
    defaultQty: 0,
    defaultMin: 5,
    qtyFields: ['disponible', 'quantity', 'cantidad'],
  }),
  papeleria: Object.freeze({
    defaultQty: 0,
    defaultMin: 3,
    qtyFields: ['disponible', 'quantity', 'cantidad'],
  }),
  electronica: Object.freeze({
    defaultQty: 1,
    defaultMin: 3,
    qtyFields: ['cantidad', 'disponible', 'quantity'],
  }),
});

/**
 * Extrae la cantidad disponible de un ítem respetando el valor 0 como dato válido.
 * Solo usa defaultQty cuando ninguno de los campos candidatos tiene un número finito.
 */
export function getCantidadDisponible(item, options = {}) {
  const {
    defaultQty = 0,
    qtyFields = ['disponible', 'quantity', 'cantidad'],
  } = options || {};

  if (!item || typeof item !== 'object') {
    return defaultQty;
  }

  for (const field of qtyFields) {
    const raw = item[field];
    if (raw === undefined || raw === null || raw === '') continue;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return defaultQty;
}

/**
 * Obtiene el umbral mínimo de stock de un ítem, usando defaultMin como fallback.
 */
export function getStockMinimo(item, options = {}) {
  const { defaultMin = 5 } = options || {};

  if (!item || typeof item !== 'object') {
    return Math.max(0, Number(defaultMin) || 0);
  }

  const candidates = [item.stock_minimo, item.minimo, item.minStock];
  for (const raw of candidates) {
    if (raw === undefined || raw === null || raw === '') continue;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, parsed);
    }
  }

  const fallback = Number(defaultMin);
  return Number.isFinite(fallback) ? Math.max(0, fallback) : 0;
}

/**
 * Evalúa el estado de stock de un ítem en tres categorías mutuamente excluyentes:
 * - 'agotado': cantidad <= 0
 * - 'bajo': cantidad > 0 y cantidad <= umbralMinimo
 * - 'optimo': cantidad > umbralMinimo
 */
export function getEstadoStock(item, options = {}) {
  if (!item || typeof item !== 'object') {
    return STOCK_ESTADOS.AGOTADO;
  }

  const disp = getCantidadDisponible(item, options);
  if (disp <= 0) {
    return STOCK_ESTADOS.AGOTADO;
  }

  const min = getStockMinimo(item, options);
  if (disp <= min) {
    return STOCK_ESTADOS.BAJO;
  }

  return STOCK_ESTADOS.OPTIMO;
}

/**
 * Normaliza valores de filtro de stock (incluyendo alias heredados como 'minimo').
 */
export function normalizeStockFilterValue(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw || raw === 'todos') return STOCK_FILTER_VALUES.TODOS;
  if (raw === 'agotado' || raw === 'agotados' || raw === 'sin_stock' || raw === 'cero') {
    return STOCK_FILTER_VALUES.AGOTADO;
  }
  if (raw === 'bajo' || raw === 'stock_bajo' || raw === 'minimo' || raw === 'critico') {
    return STOCK_FILTER_VALUES.BAJO;
  }
  if (raw === 'optimo' || raw === 'disponible') {
    return STOCK_FILTER_VALUES.OPTIMO;
  }
  return STOCK_FILTER_VALUES.TODOS;
}

/**
 * Determina si un ítem coincide con el filtro de estado de stock activo.
 */
export function matchesStockFilter(item, filterValue, options = {}) {
  const normalized = normalizeStockFilterValue(filterValue);
  if (normalized === STOCK_FILTER_VALUES.TODOS) {
    return true;
  }
  return getEstadoStock(item, options) === normalized;
}

/**
 * Calcula los contadores exactos de stock garantizando agotado + bajo + optimo === total.
 */
export function countEstadosStock(items, options = {}) {
  const list = Array.isArray(items) ? items : [];
  let total = 0;
  let agotado = 0;
  let bajo = 0;
  let optimo = 0;

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    total += 1;
    const estado = getEstadoStock(item, options);
    if (estado === STOCK_ESTADOS.AGOTADO) {
      agotado += 1;
    } else if (estado === STOCK_ESTADOS.BAJO) {
      bajo += 1;
    } else {
      optimo += 1;
    }
  }

  return { total, agotado, bajo, optimo };
}
