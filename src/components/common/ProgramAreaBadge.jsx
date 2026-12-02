import React from 'react';
import ProgramBadge, { PROGRAM_ASSETS, resolveBrandProgram } from '../ProgramBadge';
import {
  RoboticaIcon,
  NuevasTecnologiasIcon,
  TeachLabsIcon,
  SocioemocionalIcon,
  InglesIcon,
  BecasFmoIcon,
} from './FmoProgramIcons';
import { getProyectoPrograma } from '../../constants/proyectos';

export {
  RoboticaIcon,
  NuevasTecnologiasIcon,
  TeachLabsIcon,
  SocioemocionalIcon,
  InglesIcon,
  BecasFmoIcon,
};

export const NeutralAreaIcon = ({ className = 'w-5 h-5', size = 20 }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    className={className}
    fill="none"
    stroke="#6D6E71"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

export const PROGRAM_OPTIONS = [
  'Nuevas Tecnologías',
  'Robótica',
  'TeachLabs',
  'Habilidades para la Vida',
  'Inglés',
  'Becas',
  'Administración / General',
];

export function normalizeAreaText(str) {
  if (!str && str !== 0) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function resolveAreaConfig(area, defaultProgram = null) {
  const safeArea = typeof area === 'string'
    ? area
    : (area && typeof area.target?.value === 'string' ? area.target.value : '');
  const norm = normalizeAreaText(safeArea);

  if (!safeArea && !defaultProgram) {
    return {
      id: 'general',
      label: 'Sin asignar',
      Icon: NeutralAreaIcon,
      brand: PROGRAM_ASSETS.BE,
    };
  }

  if (norm === 'general' || norm === 'administracion / general' || norm === 'administracion') {
    return {
      id: 'general',
      label: safeArea || 'Administración / General',
      Icon: NeutralAreaIcon,
      brand: PROGRAM_ASSETS.BE,
    };
  }

  const brand = resolveBrandProgram(safeArea, defaultProgram || 'BE');
  const iconMap = {
    ROB: RoboticaIcon,
    NT: NuevasTecnologiasIcon,
    TL: TeachLabsIcon,
    HSPV: SocioemocionalIcon,
    INGLES: InglesIcon,
    BE: BecasFmoIcon,
  };
  return {
    id: brand.key.toLowerCase(),
    label: brand.name,
    Icon: iconMap[brand.key] || BecasFmoIcon,
    brand,
  };
}

export default function ProgramAreaBadge({
  area = '',
  programa = '',
  defaultProgram = null,
  className = '',
  iconSize: propIconSize,
  size = 'md',
  showIcon = true,
  style = {},
  label = null,
}) {
  const safeAreaStr = typeof area === 'string' ? area.trim() : (area?.nombre || area?.name || '');
  const progFromObj = typeof area === 'object' ? area?.programa : null;
  const inferredProg = programa || progFromObj || (safeAreaStr ? getProyectoPrograma(safeAreaStr) : null);
  const norm = normalizeAreaText(safeAreaStr);

  if (!safeAreaStr && !defaultProgram && !programa) {
    return (
      <span
        className={`fmo-program-pill fmo-program-pill--neutral ${className}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: size === 'sm' ? '3px 10px' : '4px 12px',
          borderRadius: '9999px',
          backgroundColor: 'var(--surface-2, #F8FAFC)',
          border: '1px solid var(--line, #E5E7EB)',
          color: 'var(--fmo-gray, #6D6E71)',
          fontFamily: "'Poppins', sans-serif",
          fontSize: size === 'sm' ? '11.5px' : '12px',
          fontWeight: 600,
          ...style,
        }}
      >
        {showIcon && <NeutralAreaIcon size={propIconSize || 16} />}
        <span>{label || 'Sin asignar'}</span>
      </span>
    );
  }

  if (norm === 'general' || norm === 'administracion' || norm === 'administracion / general' || norm === 'administrativo') {
    return (
      <ProgramBadge
        program="BE"
        variant="line"
        size={propIconSize || (size === 'sm' ? 18 : 19)}
        label={label || safeAreaStr || 'Administrativo'}
        className={className}
        style={style}
      />
    );
  }

  const genericNames = [
    'robotica',
    'nuevas tecnologias',
    'teachlabs',
    'habilidades socioemocionales',
    'habilidades para la vida',
    'ingles',
    'becas',
    'becas "educando para el futuro"',
    'general',
  ];
  const isSpecificProject = safeAreaStr && !genericNames.includes(norm);
  const resolved = resolveBrandProgram(inferredProg || safeAreaStr, defaultProgram || 'BE');
  const displayLabel = label || (isSpecificProject ? safeAreaStr : resolved.name);

  return (
    <ProgramBadge
      program={inferredProg || safeAreaStr}
      fallbackKey={defaultProgram || 'BE'}
      variant="line"
      size={propIconSize || (size === 'sm' ? 18 : 19)}
      label={displayLabel}
      className={className}
      style={style}
    />
  );
}

export function ProgramAreaSelect({
  value = '',
  onChange,
  name = 'area',
  id,
  className = '',
  showPreview = false,
  required = false,
  label = null,
  defaultProgram = null,
}) {
  const cleanValue = typeof value === 'string'
    ? value
    : (value && typeof value.target?.value === 'string' ? value.target.value : '');

  const handleChange = (e) => {
    if (typeof onChange === 'function') {
      onChange(e);
    }
  };

  return (
    <div className="program-area-select-container">
      {label && (
        <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-dim, #6D6E71)' }}>
          {label} {required && <span style={{ color: '#EF4625' }}>*</span>}
        </label>
      )}
      <select
        id={id}
        name={name}
        required={required}
        value={cleanValue}
        onChange={handleChange}
        className={`w-full font-semibold rounded-xl px-3 py-2 text-sm outline-none transition-all ${className}`}
        style={{
          fontFamily: "'Poppins', sans-serif",
          backgroundColor: 'var(--bg-input, #FFFFFF)',
          color: 'var(--text, #013A53)',
          border: '1px solid var(--line, #E5E7EB)',
        }}
      >
        <option value="">-- Seleccionar Programa / Área --</option>
        {PROGRAM_OPTIONS.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      {showPreview && cleanValue && (
        <div className="mt-2 flex items-center gap-2" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
          <span style={{ fontSize: '11px', color: 'var(--fmo-gray, #6D6E71)', fontWeight: 500 }}>
            Previsualización en inventario:
          </span>
          <ProgramAreaBadge area={cleanValue} defaultProgram={defaultProgram} />
        </div>
      )}
    </div>
  );
}
