import React from 'react';
import ProgramBadge, { PROGRAM_ASSETS } from '../ProgramBadge';

const PngProgramIcon = ({ cfg, className = 'w-5 h-5', size, style, alt }) => {
  const px = Number(size) || undefined;
  return (
    <img
      src={cfg.circleSrc}
      alt={alt || cfg.name}
      className={className}
      width={px}
      height={px}
      style={{
        ...(px ? { width: `${px}px`, height: `${px}px` } : { width: '20px', height: '20px' }),
        objectFit: 'contain',
        display: 'inline-block',
        flexShrink: 0,
        ...style,
      }}
    />
  );
};

export const RoboticaIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.ROB} alt="Robótica FMO" {...props} />;
export const TeachLabsIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.TL} alt="TeachLabs FMO" {...props} />;
export const NuevasTecnologiasIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.NT} alt="Nuevas Tecnologías FMO" {...props} />;
export const InglesIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.INGLES} alt="Inglés FMO" {...props} />;
export const SocioemocionalIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.HSPV} alt="Habilidades para la Vida FMO" {...props} />;
export const BecasFmoIcon = (props) => <PngProgramIcon cfg={PROGRAM_ASSETS.BE} alt="Becas FMO" {...props} />;
export const BecasIcon = BecasFmoIcon;

export const FmoProgramBadge = ({ programa, program, name, label, ...rest }) => (
  <ProgramBadge program={programa || program || name || label} {...rest} />
);

const FmoProgramIcons = {
  RoboticaIcon,
  TeachLabsIcon,
  NuevasTecnologiasIcon,
  InglesIcon,
  SocioemocionalIcon,
  BecasFmoIcon,
  BecasIcon,
  FmoProgramBadge,
};

export default FmoProgramIcons;
