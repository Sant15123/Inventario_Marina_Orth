import React from 'react';
import ProgramBadge, { PROGRAM_ASSETS, resolveBrandProgram } from '../ProgramBadge';

export const PROGRAM_CONFIG = {
  robotica: {
    id: 'robotica',
    nombre: PROGRAM_ASSETS.ROB.name,
    color: PROGRAM_ASSETS.ROB.hex,
    textColor: '#ffffff',
    aliases: ['robotica', 'robot', 'consumible', 'consumibles', 'stem', 'clubes'],
  },
  tecnologia: {
    id: 'tecnologia',
    nombre: PROGRAM_ASSETS.NT.name,
    color: PROGRAM_ASSETS.NT.hex,
    textColor: '#ffffff',
    aliases: ['tecnologia', 'computo', 'equipo', 'equipos', 'laptop', 'tablet', 'retornable', 'semillero', 'electronica', 'electrónica', 'circuito'],
  },
  teachlabs: {
    id: 'teachlabs',
    nombre: PROGRAM_ASSETS.TL.name,
    color: PROGRAM_ASSETS.TL.hex,
    textColor: '#ffffff',
    aliases: ['teachlabs', 'teachlab', 'papeleria', 'pedagogico', 'laboratorio', 'raton', 'lectura'],
  },
  ingles: {
    id: 'ingles',
    nombre: PROGRAM_ASSETS.INGLES.name,
    color: PROGRAM_ASSETS.INGLES.hex,
    textColor: '#ffffff',
    aliases: ['ingles', 'english', 'idiomas', 'bilinguismo'],
  },
  socioemocional: {
    id: 'socioemocional',
    nombre: PROGRAM_ASSETS.HSPV.name,
    color: PROGRAM_ASSETS.HSPV.hex,
    textColor: '#013A53',
    aliases: ['socioemocional', 'socio', 'vida', 'colores', 'siembra', 'emocional', 'hspv', 'hse'],
  },
  becas: {
    id: 'becas',
    nombre: PROGRAM_ASSETS.BE.name,
    color: PROGRAM_ASSETS.BE.hex,
    textColor: '#013A53',
    aliases: ['becas', 'educando', 'futuro', 'institucional', 'liderazgo', 'general'],
  },
};

export function resolveProgram(term) {
  const cfg = resolveBrandProgram(term, 'BE');
  const map = {
    ROB: PROGRAM_CONFIG.robotica,
    NT: PROGRAM_CONFIG.tecnologia,
    TL: PROGRAM_CONFIG.teachlabs,
    INGLES: PROGRAM_CONFIG.ingles,
    HSPV: PROGRAM_CONFIG.socioemocional,
    BE: PROGRAM_CONFIG.becas,
  };
  return map[cfg.key] || PROGRAM_CONFIG.becas;
}

export function RoboticaIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="ROB" variant="circle" size={size} className={className} />;
}

export function NuevasTecnologiasIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="NT" variant="circle" size={size} className={className} />;
}

export function TeachLabsIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="TL" variant="circle" size={size} className={className} />;
}

export function InglesIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="INGLES" variant="circle" size={size} className={className} />;
}

export function SocioemocionalIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="HSPV" variant="circle" size={size} className={className} />;
}

export function BecasIcon({ size = 20, className = '' }) {
  return <ProgramBadge program="BE" variant="circle" size={size} className={className} />;
}

export default function ProgramBadgeIcon({
  categoria = '',
  proyecto = '',
  program = '',
  size = 18,
  variant = 'icon',
  label = '',
  className = '',
  style = {},
}) {
  const term = categoria || proyecto || program;

  if (variant === 'icon') {
    return (
      <ProgramBadge
        program={term}
        variant="circle"
        size={Math.max(18, Number(size) || 18)}
        className={className}
        style={style}
      />
    );
  }

  if (variant === 'solid') {
    const boxSize = Math.max(28, (Number(size) || 20) + 12);
    return (
      <ProgramBadge
        program={term}
        variant="circle"
        size={boxSize}
        className={className}
        style={style}
      />
    );
  }

  return (
    <ProgramBadge
      program={term}
      variant="line"
      size={Math.max(18, Number(size) || 18)}
      label={label}
      className={className}
      style={style}
    />
  );
}
