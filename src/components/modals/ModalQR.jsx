import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import QRStickerLabel from '../common/QRStickerLabel';

export default function ModalQR({ activo, item, onClose, onBack, moduleHint = '' }) {
  const targetActivo = activo || item;
  const [sizeVariant, setSizeVariant] = useState('estandar');

  if (!targetActivo) return null;

  const placa = targetActivo.placa || targetActivo.code || targetActivo.codigo || targetActivo.id || 'S-PLACA';
  const nombre =
    targetActivo.nombre ||
    targetActivo.name ||
    targetActivo.equipo ||
    targetActivo.material ||
    'Equipo Tecnológico';
  const serial = targetActivo.serial || '';
  const categoria = targetActivo.subcategoria || targetActivo.categoria || targetActivo.category || '';
  const sede = targetActivo.sede || targetActivo.ubicacion || 'Medellín';

  // URL dinámica que codifica el QR para abrir la ficha pública al escanearlo con el celular
  const qrUrl =
    targetActivo.qrUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}/activo/${encodeURIComponent(placa)}`
      : `https://inventario.fundacionmarinaorth.org/activo/${encodeURIComponent(placa)}`);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal-dialog qr-dialog no-print-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '460px', width: '100%' }}
      >
        <div className="modal-header no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="btn small ghost"
                style={{ padding: '4px 8px', fontSize: '12px' }}
                title="Volver a la ficha técnica"
              >
                ← Volver
              </button>
            )}
            <h3 style={{ margin: 0 }}>Vista previa de etiqueta QR</h3>
          </div>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        {/* Selector de tamaño de etiqueta (oculto al imprimir) */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '10px 20px',
            borderBottom: '1px solid var(--line, #E5E7EB)',
            backgroundColor: 'var(--surface, #FFFFFF)',
            fontSize: '12px',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--text-dim, #6D6E71)' }}>Tamaño de etiqueta:</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            {[
              { id: 'estandar', label: 'Estándar 6×7 cm' },
              { id: 'compacta', label: 'Compacta 5×5 cm' },
            ].map((opt) => {
              const active = sizeVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSizeVariant(opt.id)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: active ? '1.5px solid #7B2CBF' : '1px solid var(--line, #E5E7EB)',
                    backgroundColor: active ? 'rgba(123, 44, 191, 0.12)' : 'transparent',
                    color: active ? '#7B2CBF' : 'var(--text-dim, #6D6E71)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lienzo neutro suave para resaltar el borde punteado de corte */}
        <div
          className="qr-printable-area"
          style={{
            backgroundColor: 'var(--bg, #F4F4F2)',
            padding: '24px 16px',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <QRStickerLabel
            codigo={placa}
            nombre={nombre}
            serial={serial}
            categoria={categoria}
            sede={sede}
            qrUrl={qrUrl}
            item={targetActivo}
            moduleHint={moduleHint}
            sizeVariant={sizeVariant}
            className="printable-label"
          />
        </div>

        {/* Botones de acción en pantalla (ocultos al imprimir) */}
        <div className="modal-footer no-print" style={{ justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="button"
            className="btn ghost"
            onClick={onClose}
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            style={{
              padding: '9px 18px',
              borderRadius: '10px',
              backgroundColor: '#7B2CBF',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '13px',
              border: 'none',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              boxShadow: '0 4px 12px rgba(123, 44, 191, 0.3)',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#5A189A')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#7B2CBF')}
          >
            <Printer size={15} />
            <span>Imprimir ahora</span>
          </button>
        </div>
      </div>
    </div>
  );
}
