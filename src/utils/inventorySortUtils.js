/**
 * UTILITARIOS DE ORDENAMIENTO NATURAL POR CÓDIGO / PLACA (SIGA-FMO)
 * Garantiza orden secuencial ascendente alfanumérico sin mutar arreglos de React.
 */

const PLACEHOLDER_CODES = new Set(['', '—', '-', 'sin-cod', 's/p', 's/c', 'n/a']);

export const naturalCodeCollator = new Intl.Collator('es', {
  numeric: true,
  sensitivity: 'base',
});

/**
 * Extrae el código o placa institucional de un ítem de inventario,
 * priorizando códigos de negocio (`placa`, `codigo`, `code`, `id_referencia`)
 * antes que posibles UUID internos en `id`.
 */
export function extractCodigoItem(item) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string' || typeof item === 'number') {
    const raw = String(item).trim();
    return PLACEHOLDER_CODES.has(raw.toLowerCase()) ? '' : raw;
  }
  if (typeof item !== 'object') return '';

  const candidates = [
    item.placa,
    item.codigo,
    item.code,
    item.id_referencia,
    item.id,
  ];

  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (!str || PLACEHOLDER_CODES.has(str.toLowerCase())) continue;
    return str;
  }
  return '';
}

/**
 * Comparador alfanumérico natural por código/placa (`Rob0002` < `Rob0010`,
 * `Pape0036` < `Pape1001`, `ACT-FMO-002` < `ACT-FMO-010`, `P2` < `P10`).
 */
export function sortByCodigoNatural(a, b) {
  const codA = extractCodigoItem(a);
  const codB = extractCodigoItem(b);

  if (!codA && !codB) {
    const nomA = String(a?.nombre || a?.material || a?.name || '').trim();
    const nomB = String(b?.nombre || b?.material || b?.name || '').trim();
    return naturalCodeCollator.compare(nomA, nomB);
  }
  if (!codA) return 1;
  if (!codB) return -1;

  const cmp = naturalCodeCollator.compare(codA, codB);
  if (cmp !== 0) return cmp;

  const nomA = String(a?.nombre || a?.material || a?.name || '').trim();
  const nomB = String(b?.nombre || b?.material || b?.name || '').trim();
  return naturalCodeCollator.compare(nomA, nomB);
}

/**
 * Retorna una copia ordenada naturalmente sin mutar el arreglo original.
 */
export function sortItemsByCodigoNatural(list) {
  return Array.isArray(list) ? [...list].sort(sortByCodigoNatural) : [];
}
