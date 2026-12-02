import brandTokens from '../assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json';
import { resolveBrandProgram } from '../components/ProgramBadge';

export const FMO_COLORS = {
  purple: brandTokens.primary.purple,
  purpleDark: brandTokens.primary.purple_dark,
  purpleLight: brandTokens.primary.purple_light,
  lime: brandTokens.primary.lime,
  navy: brandTokens.primary.navy,
  gray: brandTokens.primary.gray,
  robotica: brandTokens.programs.ROB.hex,
  tecnologia: brandTokens.programs.NT.hex,
  teachlabs: brandTokens.programs.TL.hex,
  ingles: brandTokens.programs.INGLES.hex,
  socioemocional: brandTokens.programs.HSPV.hex,
  institucional: brandTokens.programs.BE.hex,
  azulComplementario: brandTokens.primary.navy,
  grisInstitucional: brandTokens.primary.gray,
};

export function getCategoryBadgeClass(categoria) {
  const cfg = resolveBrandProgram(categoria, 'BE');
  return `fmo-program-pill fmo-program-pill--${cfg.key.toLowerCase()}`;
}

export function getProyectoBadgeClass(proyecto) {
  const cfg = resolveBrandProgram(proyecto, 'BE');
  return `fmo-program-pill fmo-program-pill--${cfg.key.toLowerCase()}`;
}

export function getProgramIconContainerClass() {
  return 'flex items-center justify-center rounded-xl';
}
