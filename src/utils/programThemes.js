import brandTokens from '../assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json';
import { PROGRAM_ASSETS, resolveBrandProgram } from '../components/ProgramBadge';

export function normalizeProgramName(str) {
  if (typeof str !== 'string') return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const PROGRAM_HEADER_PALETTE = {
  NT: {
    key: 'NT',
    name: brandTokens.programs.NT.name,
    primary: brandTokens.programs.NT.hex,
    softBg: brandTokens.programs.NT.soft_bg,
    gradient: 'linear-gradient(135deg, #00ABCC 0%, #007E99 100%)',
    textColor: '#FFFFFF',
    subtextColor: 'rgba(255, 255, 255, 0.86)',
    iconBg: 'rgba(255, 255, 255, 0.18)',
    iconBorder: 'rgba(255, 255, 255, 0.35)',
    closeHoverBg: 'rgba(255, 255, 255, 0.18)',
    accentBorder: brandTokens.programs.NT.hex,
    cardBorder: 'rgba(0, 171, 204, 0.45)',
    circleSrc: PROGRAM_ASSETS.NT.circleSrc,
    lineSrc: PROGRAM_ASSETS.NT.lineSrc,
  },
  ROB: {
    key: 'ROB',
    name: brandTokens.programs.ROB.name,
    primary: brandTokens.programs.ROB.hex,
    softBg: brandTokens.programs.ROB.soft_bg,
    gradient: 'linear-gradient(135deg, #103B56 0%, #092436 100%)',
    textColor: '#FFFFFF',
    subtextColor: 'rgba(255, 255, 255, 0.85)',
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconBorder: 'rgba(255, 255, 255, 0.3)',
    closeHoverBg: 'rgba(255, 255, 255, 0.16)',
    accentBorder: '#ABD037',
    cardBorder: 'rgba(16, 59, 86, 0.45)',
    circleSrc: PROGRAM_ASSETS.ROB.circleSrc,
    lineSrc: PROGRAM_ASSETS.ROB.lineSrc,
  },
  TL: {
    key: 'TL',
    name: brandTokens.programs.TL.name,
    primary: brandTokens.programs.TL.hex,
    softBg: brandTokens.programs.TL.soft_bg,
    gradient: 'linear-gradient(135deg, #73479C 0%, #512D73 100%)',
    textColor: '#FFFFFF',
    subtextColor: 'rgba(255, 255, 255, 0.85)',
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconBorder: 'rgba(255, 255, 255, 0.32)',
    closeHoverBg: 'rgba(255, 255, 255, 0.16)',
    accentBorder: brandTokens.programs.TL.hex,
    cardBorder: 'rgba(115, 71, 156, 0.45)',
    circleSrc: PROGRAM_ASSETS.TL.circleSrc,
    lineSrc: PROGRAM_ASSETS.TL.lineSrc,
  },
  INGLES: {
    key: 'INGLES',
    name: brandTokens.programs.INGLES.name,
    primary: brandTokens.programs.INGLES.hex,
    softBg: brandTokens.programs.INGLES.soft_bg,
    gradient: 'linear-gradient(135deg, #EF4625 0%, #C43214 100%)',
    textColor: '#FFFFFF',
    subtextColor: 'rgba(255, 255, 255, 0.86)',
    iconBg: 'rgba(255, 255, 255, 0.18)',
    iconBorder: 'rgba(255, 255, 255, 0.35)',
    closeHoverBg: 'rgba(255, 255, 255, 0.18)',
    accentBorder: brandTokens.programs.INGLES.hex,
    cardBorder: 'rgba(239, 70, 37, 0.45)',
    circleSrc: PROGRAM_ASSETS.INGLES.circleSrc,
    lineSrc: PROGRAM_ASSETS.INGLES.lineSrc,
  },
  HSPV: {
    key: 'HSPV',
    name: brandTokens.programs.HSPV.name,
    primary: brandTokens.programs.HSPV.hex,
    softBg: brandTokens.programs.HSPV.soft_bg,
    gradient: 'linear-gradient(135deg, #F9B217 0%, #E09800 100%)',
    textColor: '#013A53',
    subtextColor: 'rgba(1, 58, 83, 0.85)',
    iconBg: 'rgba(1, 58, 83, 0.12)',
    iconBorder: 'rgba(1, 58, 83, 0.28)',
    closeHoverBg: 'rgba(1, 58, 83, 0.12)',
    accentBorder: '#013A53',
    cardBorder: 'rgba(249, 178, 23, 0.55)',
    circleSrc: PROGRAM_ASSETS.HSPV.circleSrc,
    lineSrc: PROGRAM_ASSETS.HSPV.lineSrc,
  },
  BE: {
    key: 'BE',
    name: brandTokens.programs.BE.name,
    primary: brandTokens.programs.BE.hex,
    softBg: brandTokens.programs.BE.soft_bg,
    gradient: 'linear-gradient(135deg, #ABD037 0%, #8EB122 100%)',
    textColor: '#013A53',
    subtextColor: 'rgba(1, 58, 83, 0.85)',
    iconBg: 'rgba(1, 58, 83, 0.12)',
    iconBorder: 'rgba(1, 58, 83, 0.28)',
    closeHoverBg: 'rgba(1, 58, 83, 0.12)',
    accentBorder: '#013A53',
    cardBorder: 'rgba(171, 208, 55, 0.55)',
    circleSrc: PROGRAM_ASSETS.BE.circleSrc,
    lineSrc: PROGRAM_ASSETS.BE.lineSrc,
  },
  default: {
    key: 'default',
    name: 'General / Institucional',
    primary: brandTokens.primary.purple,
    softBg: '#F2EDF7',
    gradient: 'linear-gradient(135deg, #7B2CBF 0%, #5A189A 100%)',
    textColor: '#FFFFFF',
    subtextColor: 'rgba(255, 255, 255, 0.85)',
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconBorder: 'rgba(171, 208, 55, 0.45)',
    closeHoverBg: 'rgba(255, 255, 255, 0.16)',
    accentBorder: brandTokens.primary.lime,
    cardBorder: 'rgba(123, 44, 191, 0.35)',
    circleSrc: null,
    lineSrc: null,
  },
};

const PROGRAM_KEY_ALIASES = {
  nt: 'NT',
  'nuevas tecnologias': 'NT',
  rob: 'ROB',
  robotica: 'ROB',
  tl: 'TL',
  teachlabs: 'TL',
  ingles: 'INGLES',
  hspv: 'HSPV',
  hse: 'HSPV',
  'habilidades para la vida': 'HSPV',
  'habilidades socioemocionales': 'HSPV',
  be: 'BE',
  becas: 'BE',
  'becas / institucional': 'BE',
  voluntarios: 'BE',
  default: 'default',
  general: 'default',
  institucional: 'default',
  administracion: 'default',
  administrativo: 'default',
  mobiliario: 'default',
};

/**
 * Devuelve el degradado y los colores de texto/ícono contrastantes para encabezados
 * de modales según el programa FMO seleccionado (insensible a mayúsculas y tildes).
 */
export function getProgramHeaderTheme(areaOrProgram, fallbackKey = 'default') {
  const normFallback = normalizeProgramName(fallbackKey);
  const resolvedFallbackKey = PROGRAM_KEY_ALIASES[normFallback] || 'default';

  const norm = normalizeProgramName(areaOrProgram);
  if (!norm) {
    return PROGRAM_HEADER_PALETTE[resolvedFallbackKey] || PROGRAM_HEADER_PALETTE.default;
  }

  if (PROGRAM_KEY_ALIASES[norm]) {
    return PROGRAM_HEADER_PALETTE[PROGRAM_KEY_ALIASES[norm]];
  }

  if (norm.includes('general') || norm.includes('administr') || norm.includes('institucional') || norm.includes('mobiliario')) {
    return PROGRAM_HEADER_PALETTE.default;
  }

  if (norm.includes('voluntari') || norm.includes('beca')) {
    return PROGRAM_HEADER_PALETTE.BE;
  }

  if (norm.includes('hspv') || norm.includes('hse') || norm.includes('socio') || norm.includes('vida')) {
    return PROGRAM_HEADER_PALETTE.HSPV;
  }

  if (norm.includes('ingles') || norm.includes('biling') || norm.includes('english')) {
    return PROGRAM_HEADER_PALETTE.INGLES;
  }

  if (norm.includes('teach') || norm.includes('papel')) {
    return PROGRAM_HEADER_PALETTE.TL;
  }

  if (norm.includes('tecnolog') || norm.includes('comput') || norm.includes('tic')) {
    return PROGRAM_HEADER_PALETTE.NT;
  }

  if (norm.includes('robot') || norm.includes('electron') || norm.includes('maker')) {
    return PROGRAM_HEADER_PALETTE.ROB;
  }

  const brandResolved = resolveBrandProgram(areaOrProgram, resolvedFallbackKey === 'default' ? 'BE' : resolvedFallbackKey);
  if (resolvedFallbackKey === 'default' && !norm.includes('beca') && brandResolved?.key === 'BE') {
    return PROGRAM_HEADER_PALETTE.default;
  }
  return PROGRAM_HEADER_PALETTE[brandResolved?.key] || PROGRAM_HEADER_PALETTE[resolvedFallbackKey] || PROGRAM_HEADER_PALETTE.default;
}

const buildLegacyTheme = (headerCfg) => ({
  name: headerCfg.name,
  primary: headerCfg.primary,
  softBg: headerCfg.softBg,
  headerBg: headerCfg.gradient,
  headerText: headerCfg.textColor,
  headerSubtext: headerCfg.subtextColor,
  accentBorder: headerCfg.accentBorder,
  buttonBg: brandTokens.primary.lime,
  buttonHover: '#9BC02B',
  buttonText: brandTokens.primary.navy,
  iconBg: headerCfg.iconBg,
  iconColor: headerCfg.textColor,
  iconBorder: headerCfg.iconBorder,
  closeHoverBg: headerCfg.closeHoverBg,
  cardBorder: headerCfg.cardBorder,
  circleSrc: headerCfg.circleSrc,
  lineSrc: headerCfg.lineSrc,
});

export const PROGRAM_THEMES = {
  'Robótica': buildLegacyTheme(PROGRAM_HEADER_PALETTE.ROB),
  'Nuevas Tecnologías': buildLegacyTheme(PROGRAM_HEADER_PALETTE.NT),
  'TeachLabs': buildLegacyTheme(PROGRAM_HEADER_PALETTE.TL),
  'Habilidades Socioemocionales': buildLegacyTheme(PROGRAM_HEADER_PALETTE.HSPV),
  'Inglés': buildLegacyTheme(PROGRAM_HEADER_PALETTE.INGLES),
  'Becas / Institucional': buildLegacyTheme(PROGRAM_HEADER_PALETTE.BE),
  default: buildLegacyTheme(PROGRAM_HEADER_PALETTE.default),
};

export function getProgramTheme(areaName, fallbackKey = 'default') {
  const headerTheme = getProgramHeaderTheme(areaName, fallbackKey);
  return buildLegacyTheme(headerTheme);
}

export default PROGRAM_THEMES;
