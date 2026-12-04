export const PROGRAM_MODULE_FALLBACK = {
  activos: 'NT',
  equipos_electronica: 'ROB',
  consumibles: 'ROB',
  papeleria: 'TL',
  mobiliario: 'GENERAL',
};

export const PROGRAM_KEY_TO_LABEL = {
  NT: 'Nuevas Tecnologías',
  ROB: 'Robótica',
  TL: 'TeachLabs',
  HSPV: 'Habilidades para la Vida',
  INGLES: 'Inglés',
  BE: 'Becas',
  GENERAL: 'General',
};

const NON_SPECIFIC_PROGRAM_VALUES = new Set([
  '',
  'general',
  'institucional',
  'administracion / general',
  'administracion',
  'sin asignar',
  'na',
  'n/a',
  '-',
  '—',
]);

export function stripAccentsLower(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function matchExplicitPrograma(raw) {
  const t = stripAccentsLower(raw);
  if (NON_SPECIFIC_PROGRAM_VALUES.has(t)) return null;

  if (
    t === 'rob' ||
    t.includes('robot') ||
    t.includes('electron') ||
    t.includes('clubes de robotica')
  ) {
    return 'ROB';
  }
  if (
    t === 'nt' ||
    t.includes('nuevas tecnologias') ||
    t.includes('nuevas tec') ||
    t.includes('tecnologia') ||
    t === 'ti' ||
    t === 'tic' ||
    /\bti\b/.test(t) ||
    /\btic\b/.test(t)
  ) {
    return 'NT';
  }
  if (
    t === 'tl' ||
    t.includes('teachlabs') ||
    t.includes('teach labs') ||
    t.includes('papel')
  ) {
    return 'TL';
  }
  if (
    t === 'hspv' ||
    t === 'hse' ||
    t.includes('habilidades para la vida') ||
    t.includes('habilidades')
  ) {
    return 'HSPV';
  }
  if (
    t === 'ingles' ||
    t === 'english' ||
    t.includes('ingles') ||
    t.includes('english') ||
    t.includes('bilinguismo')
  ) {
    return 'INGLES';
  }
  if (t === 'be' || t.includes('becas') || t === 'beca') {
    return 'BE';
  }
  return null;
}

/**
 * Fuente única de verdad para asignar el programa oficial FMO a un registro
 * en todos los módulos del sistema (Inventario y Resumen).
 */
export function resolveProgramaFMO(item, modulo) {
  const explicitCandidates = [
    item?.programa,
    item?.programa_fmo,
    item?.area_asignada,
    item?.area,
    item?.linea_educativa,
  ].filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

  let explicitMatched = null;
  for (const candidate of explicitCandidates) {
    const matched = matchExplicitPrograma(candidate);
    if (matched) {
      explicitMatched = matched;
      break;
    }
  }

  // Consumibles de Robótica clasifican en Robótica salvo asignación explícita a TL, HSPV, Inglés o Becas
  if (modulo === 'consumibles') {
    if (explicitMatched && ['TL', 'HSPV', 'INGLES', 'BE'].includes(explicitMatched)) {
      return explicitMatched;
    }
    return 'ROB';
  }

  if (explicitMatched) {
    return explicitMatched;
  }

  return PROGRAM_MODULE_FALLBACK[modulo] || 'GENERAL';
}

export function resolveProgramaFMOLabel(item, modulo) {
  const key = resolveProgramaFMO(item, modulo);
  return PROGRAM_KEY_TO_LABEL[key] || PROGRAM_KEY_TO_LABEL.GENERAL;
}
