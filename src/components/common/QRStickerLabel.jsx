import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { PROGRAM_ASSETS, LogoBlanco } from '../ProgramBadge';
import { getProgramHeaderTheme } from '../../utils/programThemes';

const MODULE_LABELS = {
  activos: 'CONTROL DE ACTIVOS FIJOS',
  electronica: 'CONTROL DE ELECTRÓNICA',
  consumibles: 'INSUMO DE ROBÓTICA',
  papeleria: 'INSUMO DE PAPELERÍA',
  mobiliario: 'CONTROL DE MOBILIARIO',
};

/**
 * Determina la etiqueta institucional superior según el módulo o prefijo de código.
 */
export function resolveQRModuleLabel(item = {}, moduleHint = '') {
  const hint = String(moduleHint || item._modulo || item.modulo || '').toLowerCase();
  if (hint.includes('electr')) return MODULE_LABELS.electronica;
  if (hint.includes('consum') || hint.includes('robot')) return MODULE_LABELS.consumibles;
  if (hint.includes('papel')) return MODULE_LABELS.papeleria;
  if (hint.includes('mobil')) return MODULE_LABELS.mobiliario;
  if (hint.includes('activ') || hint.includes('tecn')) return MODULE_LABELS.activos;

  const code = String(item.placa || item.code || item.codigo || item.id || '').toUpperCase();
  if (code.startsWith('ELE')) return MODULE_LABELS.electronica;
  if (code.startsWith('ROB')) return MODULE_LABELS.consumibles;
  if (code.startsWith('PAPE')) return MODULE_LABELS.papeleria;
  if (code.startsWith('MOB')) return MODULE_LABELS.mobiliario;
  return MODULE_LABELS.activos;
}

/**
 * Resuelve el color oficial e ícono circular del programa del ítem.
 * Si no tiene programa asignado, devuelve morado #7B2CBF e isotipo blanco.
 */
export function resolveQRProgramVisual(item = {}) {
  const rawArea = item.area_asignada || item.area || item.programa || item.area_proceso || '';
  const theme = getProgramHeaderTheme(rawArea, 'default');
  const progAsset = theme.key !== 'default' ? PROGRAM_ASSETS[theme.key] : null;

  return {
    key: theme.key,
    accentHex: progAsset?.hex || '#7B2CBF',
    circleSrc: progAsset?.circleSrc || null,
    programName: progAsset?.name || 'Fundación Marina Orth',
  };
}

/**
 * Tarjeta física / sticker de código QR rediseñada para SIGA-FMO.
 * Mantiene fondo blanco puro (#FFFFFF) incluso en Modo Oscuro para impresión nítida.
 */
export default function QRStickerLabel({
  codigo,
  nombre,
  serial = '',
  categoria = '',
  sede = 'Medellín',
  qrUrl,
  item = {},
  moduleHint = '',
  sizeVariant = 'estandar', // 'estandar' (6x7 cm) | 'compacta' (5x5 cm)
  copiaNumero,
  totalCopias = 1,
  className = '',
  style = {},
}) {
  const isCompact = sizeVariant === 'compacta';
  const moduleLabel = resolveQRModuleLabel({ ...item, codigo }, moduleHint);
  const { accentHex, circleSrc, programName } = resolveQRProgramVisual(item);

  const cleanSerial = serial && serial !== '—' && serial !== 'N/A' ? String(serial).trim() : '';
  const cleanCat = categoria && categoria !== '—' ? String(categoria).trim() : 'Inventario FMO';
  const cleanSede = sede && sede !== '—' ? String(sede).trim() : 'Medellín';

  return (
    <div
      className={`qr-sticker-card ${isCompact ? 'qr-sticker-compact' : 'qr-sticker-standard'} ${className}`}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#111827',
        border: '1.5px dashed #9CA3AF',
        borderRadius: '14px',
        padding: isCompact ? '10px 10px 9px' : '13px 14px 12px',
        width: isCompact ? '196px' : '242px',
        maxWidth: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        textAlign: 'center',
        boxSizing: 'border-box',
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
        fontFamily: "'Poppins', sans-serif",
        ...style,
      }}
    >
      {/* Encabezado superior: Ícono circular del programa + módulo institucional */}
      <div style={{ width: '100%' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            paddingBottom: isCompact ? '6px' : '7px',
          }}
        >
          {circleSrc ? (
            <img
              src={circleSrc}
              alt={programName}
              title={programName}
              width={isCompact ? 26 : 30}
              height={isCompact ? 26 : 30}
              loading="eager"
              decoding="sync"
              className="object-contain"
              style={{
                width: isCompact ? '26px' : '30px',
                height: isCompact ? '26px' : '30px',
                borderRadius: '9999px',
                objectFit: 'contain',
                flexShrink: 0,
                display: 'block',
              }}
            />
          ) : (
            <div
              title="Fundación Marina Orth"
              style={{
                width: isCompact ? '26px' : '30px',
                height: isCompact ? '26px' : '30px',
                borderRadius: '9999px',
                backgroundColor: '#7B2CBF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '4px',
                flexShrink: 0,
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <img
                src={LogoBlanco}
                alt="FMO"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
          )}

          <span
            style={{
              fontSize: isCompact ? '8.5px' : '9.5px',
              fontWeight: 700,
              letterSpacing: '0.07em',
              textTransform: 'uppercase',
              color: '#6D6E71',
              lineHeight: 1.15,
              textAlign: 'right',
              flex: 1,
            }}
          >
            {moduleLabel}
          </span>
        </div>

        {/* Línea divisoria horizontal 2px con color oficial del programa */}
        <div
          style={{
            width: '100%',
            height: '2px',
            backgroundColor: accentHex,
            borderRadius: '999px',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        />
      </div>

      {/* Centro: Código QR de alto contraste */}
      <div
        style={{
          margin: isCompact ? '8px 0' : '10px 0',
          padding: '2px',
          backgroundColor: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <QRCodeSVG
          value={qrUrl}
          size={isCompact ? 114 : 138}
          level="H"
          includeMargin={false}
          bgColor="#FFFFFF"
          fgColor="#000000"
        />
      </div>

      {/* Bloque inferior de identificación: 3 líneas centradas */}
      <div style={{ width: '100%', minWidth: 0 }}>
        <div
          style={{
            fontSize: isCompact ? '14px' : '16px',
            fontWeight: 800,
            letterSpacing: '0.04em',
            color: '#111827',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.15,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {codigo}
        </div>

        <div
          title={nombre}
          style={{
            fontSize: isCompact ? '11px' : '12px',
            fontWeight: 700,
            color: accentHex === '#ABD037' ? '#013A53' : accentHex,
            lineHeight: 1.25,
            marginTop: '2px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {nombre}
        </div>

        <div
          style={{
            fontSize: isCompact ? '9.5px' : '10.5px',
            color: '#6D6E71',
            marginTop: '3px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {cleanSerial ? `S/N: ${cleanSerial} · ` : `${cleanCat} · `}
          <span
            style={{
              fontWeight: 700,
              color: accentHex === '#ABD037' ? '#013A53' : accentHex,
            }}
          >
            {cleanSede}
          </span>
          {totalCopias > 1 && (
            <span style={{ color: '#6D6E71', marginLeft: '4px' }}>(c.{copiaNumero})</span>
          )}
        </div>
      </div>
    </div>
  );
}
