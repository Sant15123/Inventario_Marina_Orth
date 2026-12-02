import brandTokens from '../assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json';
import { resolveBrandProgram } from '../components/ProgramBadge';

const HEADER_GRADIENT = `linear-gradient(135deg, ${brandTokens.primary.purple} 0%, ${brandTokens.primary.purple_dark} 100%)`;

export const PROGRAM_THEMES = {
  'Robótica': {
    name: brandTokens.programs.ROB.name,
    primary: brandTokens.programs.ROB.hex,
    softBg: brandTokens.programs.ROB.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.programs.ROB.hex,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(16, 59, 86, 0.35)',
  },
  'Nuevas Tecnologías': {
    name: brandTokens.programs.NT.name,
    primary: brandTokens.programs.NT.hex,
    softBg: brandTokens.programs.NT.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.programs.NT.hex,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.18)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(0, 171, 204, 0.38)',
  },
  'TeachLabs': {
    name: brandTokens.programs.TL.name,
    primary: brandTokens.programs.TL.hex,
    softBg: brandTokens.programs.TL.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.primary.purple,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(115, 71, 156, 0.35)',
  },
  'Habilidades Socioemocionales': {
    name: brandTokens.programs.HSPV.name,
    primary: brandTokens.programs.HSPV.hex,
    softBg: brandTokens.programs.HSPV.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.programs.HSPV.hex,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(249, 178, 23, 0.45)',
  },
  'Inglés': {
    name: brandTokens.programs.INGLES.name,
    primary: brandTokens.programs.INGLES.hex,
    softBg: brandTokens.programs.INGLES.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.programs.INGLES.hex,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(239, 70, 37, 0.35)',
  },
  'Becas / Institucional': {
    name: brandTokens.programs.BE.name,
    primary: brandTokens.programs.BE.hex,
    softBg: brandTokens.programs.BE.soft_bg,
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.primary.lime,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(255, 255, 255, 0.16)',
    iconColor: '#FFFFFF',
    cardBorder: 'rgba(171, 208, 55, 0.45)',
  },
  default: {
    name: 'General / Administración',
    primary: brandTokens.primary.purple,
    softBg: '#F2EDF7',
    headerBg: HEADER_GRADIENT,
    headerText: '#FFFFFF',
    headerSubtext: 'rgba(255, 255, 255, 0.85)',
    accentBorder: brandTokens.primary.lime,
    buttonBg: brandTokens.primary.lime,
    buttonHover: '#9BC02B',
    buttonText: brandTokens.primary.navy,
    iconBg: 'rgba(171, 208, 55, 0.20)',
    iconColor: brandTokens.primary.lime,
    cardBorder: 'rgba(123, 44, 191, 0.28)',
  },
};

export function normalizeProgramName(str) {
  if (typeof str !== 'string') return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getProgramTheme(areaName, fallbackKey = 'default') {
  if (!areaName || typeof areaName !== 'string') {
    return PROGRAM_THEMES[fallbackKey] || PROGRAM_THEMES.default;
  }
  if (PROGRAM_THEMES[areaName]) {
    return PROGRAM_THEMES[areaName];
  }
  const resolved = resolveBrandProgram(areaName, fallbackKey);
  const keyToTheme = {
    ROB: 'Robótica',
    NT: 'Nuevas Tecnologías',
    TL: 'TeachLabs',
    HSPV: 'Habilidades Socioemocionales',
    INGLES: 'Inglés',
    BE: 'Becas / Institucional',
  };
  return PROGRAM_THEMES[keyToTheme[resolved.key]] || PROGRAM_THEMES[fallbackKey] || PROGRAM_THEMES.default;
}

export default PROGRAM_THEMES;
