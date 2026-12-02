import React from 'react';
import brandTokens from '../assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json';
import LogoBlanco from '../assets/SIGA_FMO_Brand_Assets_PNG/Logo_version_BLANCO.png';
import HSPVLinea from '../assets/SIGA_FMO_Brand_Assets_PNG/HSPV_Linea_Color.png';
import HSPVCircle from '../assets/SIGA_FMO_Brand_Assets_PNG/HSPV_Logo_Contenedor_Color.png';
import INGLESLinea from '../assets/SIGA_FMO_Brand_Assets_PNG/INGLES_Linea_Color.png';
import INGLESCircle from '../assets/SIGA_FMO_Brand_Assets_PNG/INGLES_Logo_Contenedor_Color.png';
import NTLinea from '../assets/SIGA_FMO_Brand_Assets_PNG/NT_Linea_Color.png';
import NTCircle from '../assets/SIGA_FMO_Brand_Assets_PNG/NT_Logo_Contenedor_Color.png';
import TLLinea from '../assets/SIGA_FMO_Brand_Assets_PNG/TL_Linea_Color.png';
import TLCircle from '../assets/SIGA_FMO_Brand_Assets_PNG/TL_Logo_Contenedor_Color.png';
import ROBLinea from '../assets/SIGA_FMO_Brand_Assets_PNG/ROB_Linea_Color.png';
import ROBCircle from '../assets/SIGA_FMO_Brand_Assets_PNG/ROB_Logo_Contenedor_Color.png';
import BELinea from '../assets/SIGA_FMO_Brand_Assets_PNG/BE_Linea_Color.png';
import BECircle from '../assets/SIGA_FMO_Brand_Assets_PNG/BE_Logo_Contenedor_Color.png';

export { brandTokens, LogoBlanco };

export const PROGRAM_ASSETS = {
  HSPV: {
    key: 'HSPV',
    ...brandTokens.programs.HSPV,
    lineSrc: HSPVLinea,
    circleSrc: HSPVCircle,
    textOnSoft: '#8A5A00',
    darkText: '#FCD34D',
    darkBg: 'rgba(249, 178, 23, 0.16)',
  },
  INGLES: {
    key: 'INGLES',
    ...brandTokens.programs.INGLES,
    lineSrc: INGLESLinea,
    circleSrc: INGLESCircle,
    textOnSoft: '#B92513',
    darkText: '#FCA5A5',
    darkBg: 'rgba(239, 70, 37, 0.18)',
  },
  NT: {
    key: 'NT',
    ...brandTokens.programs.NT,
    lineSrc: NTLinea,
    circleSrc: NTCircle,
    textOnSoft: '#013A53',
    darkText: '#67E8F9',
    darkBg: 'rgba(0, 171, 204, 0.18)',
  },
  TL: {
    key: 'TL',
    ...brandTokens.programs.TL,
    lineSrc: TLLinea,
    circleSrc: TLCircle,
    textOnSoft: '#5A189A',
    darkText: '#D8B4FE',
    darkBg: 'rgba(115, 71, 156, 0.24)',
  },
  ROB: {
    key: 'ROB',
    ...brandTokens.programs.ROB,
    lineSrc: ROBLinea,
    circleSrc: ROBCircle,
    textOnSoft: '#103B56',
    darkText: '#93C5FD',
    darkBg: 'rgba(16, 59, 86, 0.36)',
  },
  BE: {
    key: 'BE',
    ...brandTokens.programs.BE,
    lineSrc: BELinea,
    circleSrc: BECircle,
    textOnSoft: '#013A53',
    darkText: '#ABD037',
    darkBg: 'rgba(171, 208, 55, 0.18)',
  },
};

export const OFFICIAL_PROGRAMS_LIST = [
  PROGRAM_ASSETS.NT,
  PROGRAM_ASSETS.ROB,
  PROGRAM_ASSETS.TL,
  PROGRAM_ASSETS.HSPV,
  PROGRAM_ASSETS.INGLES,
  PROGRAM_ASSETS.BE,
];

function normalizeProgramText(str) {
  if (!str && str !== 0) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Normaliza cualquier nombre de área, programa, proyecto STEAM o código
 * hacia uno de los 6 programas oficiales de brandTokens.json.
 */
export function resolveBrandProgram(programOrArea, fallbackKey = 'BE') {
  const raw = typeof programOrArea === 'string'
    ? programOrArea
    : (programOrArea?.target?.value ?? '');
  const upper = String(raw || '').trim().toUpperCase();
  if (PROGRAM_ASSETS[upper]) {
    return PROGRAM_ASSETS[upper];
  }

  const norm = normalizeProgramText(raw);
  const defNorm = normalizeProgramText(fallbackKey);

  const matchByText = (t) => {
    if (!t) return null;
    if (
      t === 'rob' ||
      t.includes('robot') ||
      t.includes('electron') ||
      t.includes('herramient') ||
      t.includes('impresion 3d') ||
      t.includes('3d') ||
      t.includes('sensor') ||
      t.includes('cable') ||
      t.includes('adaptador') ||
      t.includes('arduino') ||
      t.includes('lego') ||
      t.includes('maker') ||
      t.includes('motor') ||
      t.includes('mecatron') ||
      t.includes('dron') ||
      (t.includes('consumible') && !t.includes('papel'))
    ) {
      return PROGRAM_ASSETS.ROB;
    }
    if (
      t === 'nt' ||
      t.includes('tecnolog') ||
      t.includes('comput') ||
      t.includes('laptop') ||
      t.includes('tablet') ||
      t.includes('portatil') ||
      t.includes('equipo') ||
      t.includes('servidor') ||
      t.includes('switch') ||
      t.includes('router') ||
      t.includes('pantalla') ||
      t.includes('monitor') ||
      t.includes('tic') ||
      t.includes('semillero')
    ) {
      return PROGRAM_ASSETS.NT;
    }
    if (
      t === 'tl' ||
      t.includes('teach') ||
      t.includes('papel') ||
      t.includes('lab') ||
      t.includes('pedagog') ||
      t.includes('educa') ||
      t.includes('escolar') ||
      t.includes('aula') ||
      t.includes('docente') ||
      t.includes('cuaderno') ||
      t.includes('marcador') ||
      t.includes('cartulina') ||
      t.includes('resma') ||
      t.includes('tinta') ||
      t.includes('oficina') ||
      t.includes('raton') ||
      t.includes('lectura') ||
      t.includes('biblioteca')
    ) {
      return PROGRAM_ASSETS.TL;
    }
    if (
      t === 'hspv' ||
      t === 'hse' ||
      t.includes('socio') ||
      t.includes('emocion') ||
      t.includes('siembra') ||
      t.includes('vida') ||
      t.includes('habilidad') ||
      t.includes('bienestar') ||
      t.includes('psico') ||
      t.includes('colores')
    ) {
      return PROGRAM_ASSETS.HSPV;
    }
    if (
      t === 'ingles' ||
      t.includes('ingl') ||
      t.includes('english') ||
      t.includes('idioma') ||
      t.includes('biling') ||
      t.includes('lengua')
    ) {
      return PROGRAM_ASSETS.INGLES;
    }
    if (
      t === 'be' ||
      t.includes('beca') ||
      t.includes('volunt') ||
      t.includes('futuro') ||
      t.includes('educando') ||
      t.includes('institucional') ||
      t.includes('liderazgo')
    ) {
      return PROGRAM_ASSETS.BE;
    }
    return null;
  };

  return (
    matchByText(norm) ||
    matchByText(defNorm) ||
    PROGRAM_ASSETS[String(fallbackKey || '').toUpperCase()] ||
    PROGRAM_ASSETS.BE
  );
}

/**
 * <ProgramBadge />
 * Renderiza el identificador visual oficial de los 6 programas de la Fundación Marina Orth
 * consumiendo brandTokens.json y los PNG limpios de src/assets/SIGA_FMO_Brand_Assets_PNG/.
 *
 * - variant="line": ícono *_Linea_Color.png (18px–20px) dentro de píldora con soft_bg.
 * - variant="circle": ícono *_Logo_Contenedor_Color.png (32px–40px) circular limpio.
 */
export default function ProgramBadge({
  program,
  area,
  variant = 'line',
  label = '',
  size,
  showLabel,
  fallbackKey = 'BE',
  className = '',
  style = {},
}) {
  const cfg = resolveBrandProgram(program || area, fallbackKey);
  const displayLabel = label || cfg.name;

  if (variant === 'circle') {
    const iconSize = Number(size) || 36;
    return (
      <span
        className={`fmo-program-circle-wrap ${className}`}
        title={displayLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
          ...style,
        }}
      >
        <img
          src={cfg.circleSrc}
          alt={displayLabel}
          width={iconSize}
          height={iconSize}
          style={{
            width: `${iconSize}px`,
            height: `${iconSize}px`,
            objectFit: 'contain',
            flexShrink: 0,
            display: 'block',
          }}
        />
        {showLabel && (
          <span
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: '12.5px',
              fontWeight: 600,
              color: 'var(--text-h, #013A53)',
              whiteSpace: 'nowrap',
            }}
          >
            {displayLabel}
          </span>
        )}
      </span>
    );
  }

  // variant === 'line' (por defecto para tablas, chips y filtros rápidos)
  const iconSize = Number(size) || 19;
  return (
    <span
      className={`fmo-program-pill fmo-program-pill--${cfg.key.toLowerCase()} ${className}`}
      title={displayLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '7px',
        padding: '4px 11px',
        borderRadius: '9999px',
        backgroundColor: cfg.soft_bg,
        border: `1px solid ${cfg.hex}44`,
        color: cfg.textOnSoft,
        fontFamily: "'Poppins', sans-serif",
        fontSize: '12px',
        fontWeight: 600,
        lineHeight: 1.25,
        whiteSpace: 'nowrap',
        maxWidth: '100%',
        '--prog-hex': cfg.hex,
        '--prog-dark-bg': cfg.darkBg,
        '--prog-dark-text': cfg.darkText,
        ...style,
      }}
    >
      <img
        src={cfg.lineSrc}
        alt=""
        aria-hidden="true"
        width={iconSize}
        height={iconSize}
        style={{
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          objectFit: 'contain',
          flexShrink: 0,
          display: 'block',
        }}
      />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {displayLabel}
      </span>
    </span>
  );
}
