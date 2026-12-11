import { useMemo } from 'react';
import { Check, CheckCheck, Minus, Plus, X, PackageOpen, MapPin } from 'lucide-react';
import { available } from '../../services/mockData';
import './SeleccionEquiposPrestamo.css';

/**
 * Selección de varios equipos para un mismo préstamo.
 *
 * `seleccion` es una lista de entradas:
 *  - Equipo tecnológico: { key: placa, tipo: 'activo', itemId, nombre, placa, serial, cantidad: 1 }
 *  - Electrónica:        { key: 'ele:<itemId>', tipo: 'electronica', itemId, nombre, placa, cantidad: n }
 *
 * Cada unidad se registra como un préstamo individual en el backend.
 */

export const totalUnidadesSeleccion = (seleccion = []) =>
  seleccion.reduce((acc, it) => acc + (it.tipo === 'electronica' ? Math.max(0, Number(it.cantidad) || 0) : 1), 0);

/** Placas que se envían al backend: la placa de electrónica se repite una vez por unidad */
export const placasDeSeleccion = (seleccion = []) =>
  seleccion.flatMap((it) =>
    it.tipo === 'electronica'
      ? Array.from({ length: Math.max(0, Number(it.cantidad) || 0) }, () => it.placa)
      : [it.placa]
  );

const placaDeUnidad = (u) => u.placa || u.code;

export default function SeleccionEquiposPrestamo({ equipo, seleccion, onChange, onEnfocarEquipo }) {
  const esElectronica = equipo?.itemType === 'electronica';
  const nombreEquipo = equipo?.name || equipo?.nombre || 'Equipo';

  const unidadesDisponibles = useMemo(() => {
    if (!equipo || esElectronica) return [];
    return (equipo.units || []).filter((u) => u.status === 'disponible' && placaDeUnidad(u));
  }, [equipo, esElectronica]);

  const placasSeleccionadas = useMemo(
    () => new Set(seleccion.filter((s) => s.tipo === 'activo').map((s) => s.key)),
    [seleccion]
  );

  const maxElectronica = esElectronica ? available(equipo) : 0;
  const claveElectronica = esElectronica ? `ele:${equipo.id}` : null;
  const cantidadElectronica = esElectronica
    ? Number(seleccion.find((s) => s.key === claveElectronica)?.cantidad || 0)
    : 0;
  const placaElectronica = esElectronica
    ? (equipo.placa || placaDeUnidad(equipo.units?.[0] || {}) || '')
    : '';

  const alternarPlaca = (u) => {
    const placa = placaDeUnidad(u);
    if (placasSeleccionadas.has(placa)) {
      onChange(seleccion.filter((s) => s.key !== placa));
    } else {
      onChange([
        ...seleccion,
        { key: placa, tipo: 'activo', itemId: equipo.id, nombre: nombreEquipo, placa, serial: u.serial, cantidad: 1 },
      ]);
    }
  };

  const todasSeleccionadas =
    unidadesDisponibles.length > 0 && unidadesDisponibles.every((u) => placasSeleccionadas.has(placaDeUnidad(u)));

  const alternarTodas = () => {
    const placasEquipo = new Set(unidadesDisponibles.map(placaDeUnidad));
    const sinEsteEquipo = seleccion.filter((s) => !placasEquipo.has(s.key));
    if (todasSeleccionadas) {
      onChange(sinEsteEquipo);
    } else {
      onChange([
        ...sinEsteEquipo,
        ...unidadesDisponibles.map((u) => ({
          key: placaDeUnidad(u),
          tipo: 'activo',
          itemId: equipo.id,
          nombre: nombreEquipo,
          placa: placaDeUnidad(u),
          serial: u.serial,
          cantidad: 1,
        })),
      ]);
    }
  };

  const fijarCantidadElectronica = (valor) => {
    const n = Math.max(0, Math.min(maxElectronica, parseInt(valor, 10) || 0));
    const resto = seleccion.filter((s) => s.key !== claveElectronica);
    if (n === 0) {
      onChange(resto);
      return;
    }
    const existente = seleccion.find((s) => s.key === claveElectronica);
    const entrada = {
      key: claveElectronica,
      tipo: 'electronica',
      itemId: equipo.id,
      nombre: nombreEquipo,
      placa: placaElectronica,
      cantidad: n,
    };
    onChange(existente ? seleccion.map((s) => (s.key === claveElectronica ? entrada : s)) : [...resto, entrada]);
  };

  const quitar = (key) => onChange(seleccion.filter((s) => s.key !== key));

  // Resumen agrupado por equipo, en el orden en que se agregaron
  const grupos = useMemo(() => {
    const mapa = new Map();
    for (const s of seleccion) {
      if (!mapa.has(s.itemId)) mapa.set(s.itemId, { itemId: s.itemId, nombre: s.nombre, entradas: [] });
      mapa.get(s.itemId).entradas.push(s);
    }
    return [...mapa.values()];
  }, [seleccion]);

  const total = totalUnidadesSeleccion(seleccion);

  return (
    <div className="sel-prestamo">
      {equipo && (
        <section className="sel-prestamo__panel" aria-label={`Unidades de ${nombreEquipo}`}>
          {esElectronica ? (
            <>
              <div className="sel-prestamo__head">
                <span className="sel-prestamo__title">Cantidad de {nombreEquipo}</span>
                <span className="sel-prestamo__hint">
                  {maxElectronica} de {equipo.totalUnidades ?? maxElectronica} disponibles
                </span>
              </div>
              {maxElectronica <= 0 ? (
                <p className="sel-prestamo__warn">No hay unidades disponibles de este equipo en bodega.</p>
              ) : (
                <div className="sel-prestamo__qty-row">
                  <div className="sel-prestamo__stepper">
                    <button
                      type="button"
                      onClick={() => fijarCantidadElectronica(cantidadElectronica - 1)}
                      disabled={cantidadElectronica <= 0}
                      aria-label="Restar una unidad"
                    >
                      <Minus size={15} />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={maxElectronica}
                      value={cantidadElectronica}
                      onChange={(e) => fijarCantidadElectronica(e.target.value)}
                      aria-label={`Unidades de ${nombreEquipo} a prestar`}
                    />
                    <button
                      type="button"
                      onClick={() => fijarCantidadElectronica(cantidadElectronica + 1)}
                      disabled={cantidadElectronica >= maxElectronica}
                      aria-label="Sumar una unidad"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                  <span className="sel-prestamo__placa-ref">
                    Placa <code>{placaElectronica}</code> · cada unidad se registra por separado
                  </span>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="sel-prestamo__head">
                <span className="sel-prestamo__title">
                  Placas disponibles de {nombreEquipo} <span className="sel-prestamo__count">{unidadesDisponibles.length}</span>
                </span>
                {unidadesDisponibles.length > 1 && (
                  <button type="button" className="sel-prestamo__link" onClick={alternarTodas}>
                    <CheckCheck size={14} />
                    {todasSeleccionadas ? 'Quitar todas' : 'Seleccionar todas'}
                  </button>
                )}
              </div>
              {unidadesDisponibles.length === 0 ? (
                <p className="sel-prestamo__warn">No hay unidades disponibles de este equipo en bodega.</p>
              ) : (
                <div className="sel-prestamo__grid" role="group" aria-label="Placas disponibles">
                  {unidadesDisponibles.map((u) => {
                    const placa = placaDeUnidad(u);
                    const activa = placasSeleccionadas.has(placa);
                    const serial = u.serial && u.serial !== '—' ? u.serial : null;
                    return (
                      <button
                        key={placa}
                        type="button"
                        className={`sel-prestamo__tile${activa ? ' is-on' : ''}`}
                        aria-pressed={activa}
                        onClick={() => alternarPlaca(u)}
                      >
                        <span className="sel-prestamo__tick" aria-hidden="true">
                          {activa && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span className="sel-prestamo__tile-text">
                          <span className="sel-prestamo__tile-placa">{placa}</span>
                          <span className="sel-prestamo__tile-meta">{serial ? `S/N ${serial}` : 'Sin serial'}</span>
                          {u.ubicacion_estante && (
                            <span className="sel-prestamo__tile-meta">
                              <MapPin size={10} /> {u.ubicacion_estante}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="sel-prestamo__resumen" aria-live="polite">
        <div className="sel-prestamo__head">
          <span className="sel-prestamo__title">
            Equipos en este préstamo <span className="sel-prestamo__count">{total}</span>
          </span>
          {seleccion.length > 0 && (
            <button type="button" className="sel-prestamo__link is-danger" onClick={() => onChange([])}>
              Vaciar
            </button>
          )}
        </div>

        {grupos.length === 0 ? (
          <div className="sel-prestamo__empty">
            <PackageOpen size={18} />
            <span>Busca un equipo y elige sus placas. Puedes sumar varios equipos distintos al mismo préstamo.</span>
          </div>
        ) : (
          <ul className="sel-prestamo__list">
            {grupos.map((g) => (
              <li key={g.itemId} className="sel-prestamo__group">
                <button
                  type="button"
                  className={`sel-prestamo__group-name${equipo?.id === g.itemId ? ' is-current' : ''}`}
                  onClick={() => onEnfocarEquipo?.(g.itemId)}
                  title="Ver placas de este equipo"
                >
                  {g.nombre}
                </button>
                <div className="sel-prestamo__chips">
                  {g.entradas.map((s) => (
                    <span key={s.key} className="sel-prestamo__chip">
                      <code>{s.placa}</code>
                      {s.tipo === 'electronica' && <strong>×{s.cantidad}</strong>}
                      <button
                        type="button"
                        onClick={() => quitar(s.key)}
                        aria-label={`Quitar ${s.placa}${s.tipo === 'electronica' ? ` (${s.cantidad} uds.)` : ''} del préstamo`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
