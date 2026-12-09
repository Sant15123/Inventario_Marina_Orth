/**
 * UTILIDADES COMPARTIDAS DE CONSECUTIVOS Y COLISIONES DE CÓDIGOS (SIGA-FMO)
 * Módulo ESM puro sin dependencias de navegador (importado en Frontend y Express).
 */

export const MODULE_CODE_DEFAULTS = {
  activos: { table: 'activos', column: 'placa', prefix: 'ACT-FMO-', minPadding: 3 },
  equipos_electronica: { table: 'equipos_electronica', column: 'placa', prefix: 'ELE-FMO-', minPadding: 3 },
  consumibles: { table: 'consumibles', column: 'id', prefix: 'Rob', minPadding: 4 },
  papeleria: { table: 'papeleria', column: 'id', prefix: 'Pape', minPadding: 4 },
  mobiliario: { table: 'mobiliario', column: 'placa', prefix: 'MOB-', minPadding: 4 },
};

const escapeRegExp = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Extrae prefijo exacto, longitud de dígitos (padding) y valor numérico de un código.
 * Ej: "Rob0180" -> { prefix: "Rob", padding: 4, number: 180 }
 */
export function extractCodePrefixAndPadding(code, fallbackPrefix = '', fallbackPadding = 4) {
  const raw = String(code ?? '').trim();
  const match = raw.match(/^(.*?)(\d+)$/);
  if (match && match[2]) {
    return {
      prefix: match[1] || fallbackPrefix,
      padding: Math.max(1, match[2].length),
      number: parseInt(match[2], 10) || 0,
    };
  }
  return {
    prefix: fallbackPrefix,
    padding: Math.max(1, Number(fallbackPadding) || 4),
    number: 0,
  };
}

/**
 * Calcula el siguiente código disponible a partir de la lista actual de códigos en BD,
 * respetando orden numérico natural, relleno de ceros y evitando colisiones con códigos existentes.
 */
export function computeNextAvailableCodeFromList(
  codes = [],
  prefijo = '',
  { minPadding = 4, extraOccupied = [] } = {}
) {
  const safePrefix = String(prefijo ?? '');
  const prefixRegex = safePrefix
    ? new RegExp(`^${escapeRegExp(safePrefix)}(\\d+)$`, 'i')
    : /^.*?(\d+)$/;

  const occupied = new Set();
  let maxNum = 0;
  let detectedPadding = Math.max(1, Number(minPadding) || 1);
  let canonicalPrefix = safePrefix;

  const inspectList = [...(Array.isArray(codes) ? codes : []), ...(Array.isArray(extraOccupied) ? extraOccupied : [])];

  for (const rawItem of inspectList) {
    const val = String(rawItem ?? '').trim();
    if (!val) continue;
    occupied.add(val.toLowerCase());

    const m = val.match(prefixRegex);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
      if (m[1].length > detectedPadding) {
        detectedPadding = m[1].length;
      }
      if (safePrefix && !canonicalPrefix) {
        canonicalPrefix = safePrefix;
      }
    }
  }

  let nextNum = maxNum + 1;
  let candidate = `${canonicalPrefix}${String(nextNum).padStart(detectedPadding, '0')}`;
  while (occupied.has(candidate.toLowerCase())) {
    nextNum += 1;
    candidate = `${canonicalPrefix}${String(nextNum).padStart(detectedPadding, '0')}`;
  }

  return candidate;
}

/**
 * Detecta errores de clave única duplicada de PostgreSQL / PostgREST (código 23505 o HTTP 409).
 */
export function isDuplicateKeyPgError(err) {
  if (!err) return false;
  const code = String(err.code || err?.response?.data?.code || '').trim();
  const status = Number(err.status || err?.response?.status || 0);
  const text = `${err.message || ''} ${err.details || ''} ${err.detail || ''} ${err.hint || ''} ${err.constraint || ''}`.toLowerCase();
  return (
    code === '23505' ||
    code === 'DUPLICATE_CODE' ||
    status === 409 ||
    text.includes('23505') ||
    text.includes('duplicate key') ||
    text.includes('already exists')
  );
}

/**
 * Detecta cuando el error 23505 proviene exclusivamente de la restricción única de serial (no de placa/id).
 */
export function isDuplicateSerialPgError(err) {
  if (!isDuplicateKeyPgError(err)) return false;
  const code = String(err?.code || err?.response?.data?.code || '').trim();
  if (code === 'DUPLICATE_SERIAL') return true;
  const text = `${err?.constraint || ''} ${err?.detail || ''} ${err?.details || ''} ${err?.message || ''}`.toLowerCase();
  return text.includes('serial') && !text.includes('placa') && !text.includes('_pkey');
}
