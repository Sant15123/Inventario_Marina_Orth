import { useMemo } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  MapPin,
  Minus,
  PackageOpen,
  Plus,
  X,
} from 'lucide-react';
import {
  CATEGORIA_MAP,
  actualizarCantidadEntradaCarrito,
  quitarEntradaCarrito,
  resumenCarrito,
  togglePlacaEnCarrito,
  toggleTodasPlacasEnCarrito,
} from '../../utils/prestamosMultiCategoria';
import './CarritoMultiCategoria.css';

const placaDeUnidad = (u) => u?.placa || u?.code || '';

/**
 * Carrito unificado para operaciones multi-categoría (Préstamos y Entregas).
 * - Si se enfoca un Equipo Tecnológico ('placas'), muestra sus placas arriba sin borrar
 *   lo que ya existe en el carrito de otras categorías.
 * - Lista todos los ítems mezclados con badge de categoría y control de placas o cantidad.
 */
export default function CarritoMultiCategoria({
  focusedItem = null,
  carrito = [],
  onChangeCarrito,
  onEnfocarItem,
  onCerrarPanelPlacas,
  errorServidor = null,
}) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  const resumen = useMemo(() => resumenCarrito(safeCart), [safeCart]);

  const esFocusedPlacas = focusedItem?.modoSeleccion === 'placas';
  const unidadesDisponibles = useMemo(() => {
    if (!esFocusedPlacas || !focusedItem) return [];
    return (focusedItem.units || []).filter(
      (u) => String(u?.status || '').toLowerCase().trim() === 'disponible' && placaDeUnidad(u)
    );
  }, [esFocusedPlacas, focusedItem]);

  const placasSeleccionadas = useMemo(
    () => new Set(safeCart.filter((s) => s.categoriaKey === 'equipos').map((s) => s.placa)),
    [safeCart]
  );

  const todasPlacasActivas =
    unidadesDisponibles.length > 0 &&
    unidadesDisponibles.every((u) => placasSeleccionadas.has(placaDeUnidad(u)));

  // Agrupar entradas por ítem para conservar juntas las múltiples placas de un mismo equipo
  const grupos = useMemo(() => {
    const mapa = new Map();
    for (const entry of safeCart) {
      const groupKey = `${entry.categoriaKey}::${entry.itemId}`;
      if (!mapa.has(groupKey)) {
        mapa.set(groupKey, {
          groupKey,
          categoriaKey: entry.categoriaKey,
          tipoOperacion: entry.tipoOperacion,
          modoSeleccion: entry.modoSeleccion,
          itemId: entry.itemId,
          nombre: entry.nombre,
          entradas: [],
        });
      }
      mapa.get(groupKey).entradas.push(entry);
    }
    return [...mapa.values()];
  }, [safeCart]);

  return (
    <div className="siga-cart">
      {errorServidor && (
        <div className="siga-cart__error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{errorServidor}</span>
        </div>
      )}

      {esFocusedPlacas && focusedItem && (
        <section className="siga-cart__placas" aria-label={`Placas de ${focusedItem.nombre}`}>
          <div className="siga-cart__head">
            <span className="siga-cart__title">
              <span>Placas disponibles de {focusedItem.nombre}</span>
              <span className="siga-cart__count">{unidadesDisponibles.length}</span>
            </span>

            <div className="siga-cart__head-actions">
              {unidadesDisponibles.length > 1 && (
                <button
                  type="button"
                  className="siga-cart__link"
                  onClick={() =>
                    onChangeCarrito?.(toggleTodasPlacasEnCarrito(safeCart, focusedItem, unidadesDisponibles))
                  }
                >
                  <CheckCheck size={14} />
                  <span>{todasPlacasActivas ? 'Quitar todas' : 'Seleccionar todas'}</span>
                </button>
              )}
              {onCerrarPanelPlacas && (
                <button
                  type="button"
                  className="siga-cart__link"
                  onClick={() => onCerrarPanelPlacas()}
                  title="Ocultar selector de placas"
                >
                  <X size={13} />
                  <span>Listo</span>
                </button>
              )}
            </div>
          </div>

          {unidadesDisponibles.length === 0 ? (
            <p className="siga-cart__warn">No hay unidades disponibles de este equipo en bodega.</p>
          ) : (
            <div className="siga-cart__grid" role="group" aria-label="Placas disponibles">
              {unidadesDisponibles.map((u) => {
                const placa = placaDeUnidad(u);
                const activa = placasSeleccionadas.has(placa);
                const serial = u.serial && u.serial !== '—' ? u.serial : null;
                return (
                  <button
                    key={placa}
                    type="button"
                    className={`siga-cart__tile${activa ? ' is-on' : ''}`}
                    aria-pressed={activa}
                    onClick={() => onChangeCarrito?.(togglePlacaEnCarrito(safeCart, focusedItem, u))}
                  >
                    <span className="siga-cart__tick" aria-hidden="true">
                      {activa && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className="siga-cart__tile-text">
                      <span className="siga-cart__tile-placa">{placa}</span>
                      <span className="siga-cart__tile-meta">{serial ? `S/N ${serial}` : 'Sin serial'}</span>
                      {u.ubicacion_estante && (
                        <span className="siga-cart__tile-meta">
                          <MapPin size={10} /> {u.ubicacion_estante}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="siga-cart__resumen" aria-live="polite">
        <div className="siga-cart__head">
          <div className="siga-cart__title">
            <span>Ítems en esta operación</span>
            <span className="siga-cart__count">{resumen.totalUnidades}</span>
            {resumen.cantidadCategorias > 1 && (
              <span className="siga-cart__cats-pill">
                {resumen.cantidadCategorias} categorías
              </span>
            )}
          </div>

          {safeCart.length > 0 && (
            <button
              type="button"
              className="siga-cart__link is-danger"
              onClick={() => onChangeCarrito?.([])}
            >
              Vaciar
            </button>
          )}
        </div>

        {grupos.length === 0 ? (
          <div className="siga-cart__empty">
            <PackageOpen size={18} aria-hidden="true" />
            <span>
              Activa una o más categorías arriba y busca los ítems que necesites. Puedes mezclar equipos retornables, mobiliario, consumibles y papelería en la misma operación.
            </span>
          </div>
        ) : (
          <ul className="siga-cart__list">
            {grupos.map((g) => {
              const catMeta = CATEGORIA_MAP[g.categoriaKey] || { badgeLabel: g.categoriaKey };
              const opLabel = g.tipoOperacion === 'prestamo' ? 'Préstamo' : 'Entrega';

              if (g.modoSeleccion === 'placas') {
                return (
                  <li key={g.groupKey} className="siga-cart__group">
                    <div className="siga-cart__group-top">
                      <div className="siga-cart__group-title">
                        <span className={`siga-picker__cat-badge is-${g.categoriaKey}`}>
                          {catMeta.badgeLabel}
                        </span>
                        <button
                          type="button"
                          className={`siga-cart__group-name${focusedItem?.id === g.itemId ? ' is-current' : ''}`}
                          onClick={() => onEnfocarItem?.(g.itemId)}
                          title="Ver o agregar más placas de este equipo"
                        >
                          {g.nombre}
                        </button>
                      </div>
                      <span className={`siga-cart__op-tag is-${g.tipoOperacion}`}>{opLabel}</span>
                    </div>

                    <div className="siga-cart__chips">
                      {g.entradas.map((s) => (
                        <span key={s.key} className="siga-cart__chip">
                          <code>{s.placa}</code>
                          <button
                            type="button"
                            onClick={() => onChangeCarrito?.(quitarEntradaCarrito(safeCart, s.key))}
                            aria-label={`Quitar ${s.placa} de la operación`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </li>
                );
              }

              const entry = g.entradas[0];
              if (!entry) return null;

              return (
                <li key={g.groupKey} className="siga-cart__group is-qty">
                  <div className="siga-cart__qty-line">
                    <div className="siga-cart__qty-info">
                      <div className="siga-cart__group-title">
                        <span className={`siga-picker__cat-badge is-${g.categoriaKey}`}>
                          {catMeta.badgeLabel}
                        </span>
                        <span className="siga-cart__group-name is-static">{entry.nombre}</span>
                      </div>
                      <div className="siga-cart__qty-meta">
                        <code>{entry.code || entry.placa}</code>
                        <span className={`siga-cart__op-tag is-${g.tipoOperacion}`}>{opLabel}</span>
                        <span>· {entry.maxStock} disp.</span>
                      </div>
                    </div>

                    <div className="siga-cart__qty-controls">
                      <div className="siga-cart__stepper">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCarrito?.(
                              actualizarCantidadEntradaCarrito(safeCart, entry.key, entry.cantidad - 1)
                            )
                          }
                          disabled={entry.cantidad <= 1}
                          aria-label={`Restar 1 a ${entry.nombre}`}
                        >
                          <Minus size={14} />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={entry.maxStock}
                          value={entry.cantidad}
                          onChange={(e) =>
                            onChangeCarrito?.(
                              actualizarCantidadEntradaCarrito(safeCart, entry.key, e.target.value)
                            )
                          }
                          aria-label={`Cantidad de ${entry.nombre}`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCarrito?.(
                              actualizarCantidadEntradaCarrito(safeCart, entry.key, entry.cantidad + 1)
                            )
                          }
                          disabled={entry.cantidad >= entry.maxStock}
                          aria-label={`Sumar 1 a ${entry.nombre}`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        className="siga-cart__remove"
                        onClick={() => onChangeCarrito?.(quitarEntradaCarrito(safeCart, entry.key))}
                        title="Quitar de la lista"
                        aria-label={`Quitar ${entry.nombre} de la lista`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
