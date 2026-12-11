import { useEffect } from 'react';
import { ArrowDownToLine, X, CheckCircle2, Loader2 } from 'lucide-react';
import './RetornoMultiple.css';

/**
 * Confirmación de devolución de varios préstamos a la vez.
 * `prestamos`: movimientos de préstamo seleccionados en la tabla (itemName, unitCodes, person, sede).
 * Todos se devuelven en una sola operación: si uno falla, no se devuelve ninguno.
 */
export default function ModalRetornoMultiple({ isOpen, prestamos = [], cargando = false, onClose, onConfirmar }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const alPresionar = (e) => {
      if (e.key === 'Escape' && !cargando) onClose?.();
    };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [isOpen, cargando, onClose]);

  if (!isOpen) return null;

  const custodios = [...new Set(prestamos.map((m) => m.person).filter(Boolean))];

  return (
    <div className="retorno-lote__backdrop" onClick={() => !cargando && onClose?.()}>
      <div
        className="retorno-lote__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="retorno-lote-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="retorno-lote__header">
          <div className="retorno-lote__icon">
            <ArrowDownToLine size={20} />
          </div>
          <div className="retorno-lote__heading">
            <span>Confirmación operativa</span>
            <h3 id="retorno-lote-titulo">
              ¿Retornar {prestamos.length} {prestamos.length === 1 ? 'equipo' : 'equipos'} a bodega?
            </h3>
          </div>
          <button type="button" className="retorno-lote__close" onClick={onClose} disabled={cargando} aria-label="Cerrar">
            <X size={16} />
          </button>
        </header>

        <div className="retorno-lote__body">
          <p className="retorno-lote__intro">
            Vas a confirmar el reintegro físico de estos equipos a la bodega institucional
            {custodios.length === 1 ? (
              <> entregados por <strong>{custodios[0]}</strong>.</>
            ) : (
              <> de <strong>{custodios.length} custodios</strong>.</>
            )}
          </p>

          <ul className="retorno-lote__list">
            {prestamos.map((m) => {
              const placas = (m.unitCodes || []).filter(Boolean).join(', ') || m.itemId || '—';
              return (
                <li key={m.id}>
                  <div className="retorno-lote__item-main">
                    <strong>{m.itemName || 'Equipo'}</strong>
                    {custodios.length > 1 && <span>{m.person}</span>}
                  </div>
                  <code>{placas}</code>
                </li>
              );
            })}
          </ul>

          <div className="retorno-lote__note">
            <CheckCircle2 size={16} />
            <span>
              Cada equipo pasa a <strong>Disponible</strong> y queda una devolución en el historial. Si alguno no se
              puede devolver, no se devuelve ninguno.
            </span>
          </div>
        </div>

        <footer className="retorno-lote__footer">
          <button type="button" className="retorno-lote__btn is-ghost" onClick={onClose} disabled={cargando}>
            Cancelar
          </button>
          <button type="button" className="retorno-lote__btn is-primary" onClick={onConfirmar} disabled={cargando}>
            {cargando ? <Loader2 size={15} className="retorno-lote__spin" /> : <ArrowDownToLine size={15} />}
            {cargando ? 'Retornando…' : `Confirmar retorno (${prestamos.length})`}
          </button>
        </footer>
      </div>
    </div>
  );
}
