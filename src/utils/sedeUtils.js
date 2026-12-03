export const DEFAULT_SEDES = [
  'Medellín',
  'El Carmen de Viboral',
  'La Ceja',
  'El Retiro',
  'Santuario',
];

function stripAccentsLower(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Extrae y normaliza la sede de un registro (PostgreSQL/API) para que coincida
 * exactamente con una opción de `availableSedes` (insensible a mayúsculas y tildes).
 * Si el registro trae una sede válida no listada, la preserva limpia.
 */
export function resolveNormalizedSede(itemOrValue, availableSedes = DEFAULT_SEDES, fallback = 'Medellín') {
  const sedes = Array.isArray(availableSedes) && availableSedes.length > 0 ? availableSedes : DEFAULT_SEDES;
  const raw =
    typeof itemOrValue === 'string'
      ? itemOrValue
      : (
          itemOrValue?.sede ||
          itemOrValue?.sede_institucional ||
          itemOrValue?.municipio ||
          itemOrValue?.ubicacion_fisica ||
          itemOrValue?.ubicacion ||
          itemOrValue?.location ||
          ''
        );

  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return fallback ? resolveNormalizedSede(fallback, sedes, '') : '';
  }

  const norm = stripAccentsLower(trimmed);
  const exactMatch = sedes.find((s) => stripAccentsLower(s) === norm);
  if (exactMatch) return exactMatch;

  // Coincidencia parcial segura para valores legacy (ej. "Oficina Medellín" -> "Medellín")
  const partialMatch = sedes.find((s) => {
    const sNorm = stripAccentsLower(s);
    return sNorm.length >= 4 && norm.includes(sNorm);
  });
  if (partialMatch) return partialMatch;

  return trimmed;
}

/**
 * Devuelve la lista de opciones de sede garantizando que `currentSede`
 * (si existe y no está en la lista) aparezca dinámicamente como <option> válida.
 */
export function buildSedeOptions(availableSedes = DEFAULT_SEDES, currentSede = '') {
  const base = Array.isArray(availableSedes) && availableSedes.length > 0 ? [...availableSedes] : [...DEFAULT_SEDES];
  const trimmed = String(currentSede || '').trim();
  if (trimmed && !base.some((s) => stripAccentsLower(s) === stripAccentsLower(trimmed))) {
    return [trimmed, ...base];
  }
  return base;
}
