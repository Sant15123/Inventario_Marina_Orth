import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, X, Check } from 'lucide-react';
import { SIN_AREA } from '../../utils/areaFilterUtils';
import './AreaFilterDropdown.css';

/**
 * Filtro compacto de "Área asignada" con selección múltiple (Inventario).
 *
 * Props:
 *  - opciones: [{ value, label, count }] áreas presentes en la pestaña
 *  - sinArea: número de ítems sin área guardada (null = no mostrar la opción)
 *  - value: áreas marcadas (arreglo; vacío = todas)
 *  - onChange(nuevoArreglo)
 */
export default function AreaFilterDropdown({ opciones = [], sinArea = null, value = [], onChange, label = 'Área asignada:' }) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef(null);
  const disparadorRef = useRef(null);
  const idPanel = useId();
  const seleccion = Array.isArray(value) ? value : [];

  // Cierre al hacer clic fuera o con Esc
  useEffect(() => {
    if (!abierto) return undefined;
    const alClic = (e) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target)) setAbierto(false);
    };
    const alTecla = (e) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        disparadorRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', alClic);
    document.addEventListener('keydown', alTecla);
    return () => {
      document.removeEventListener('mousedown', alClic);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  const etiquetaDe = (valor) => (valor === SIN_AREA ? 'Sin área asignada' : valor);
  const conteoDe = (valor) =>
    valor === SIN_AREA ? (sinArea ?? 0) : (opciones.find((o) => o.value === valor)?.count ?? 0);

  let texto = 'Todas las áreas';
  if (seleccion.length === 1) {
    texto = `${etiquetaDe(seleccion[0])} (${conteoDe(seleccion[0])})`;
  } else if (seleccion.length > 1) {
    texto = `${seleccion.length} áreas: ${seleccion.map(etiquetaDe).join(', ')}`;
  }

  const alternar = (valor) => {
    const siguiente = seleccion.includes(valor) ? seleccion.filter((v) => v !== valor) : [...seleccion, valor];
    onChange?.(siguiente);
  };
  const limpiar = () => onChange?.([]);

  const Casilla = ({ marcada }) => (
    <span className={`area-filtro__check${marcada ? ' is-on' : ''}`} aria-hidden="true">
      {marcada && <Check size={11} strokeWidth={3.5} />}
    </span>
  );

  return (
    <div className="filter-group area-filtro" ref={contenedorRef}>
      <label className="text-[#6d6e71] font-medium text-sm" htmlFor={`${idPanel}-btn`}>
        {label}
      </label>
      <div className={`area-filtro__control${seleccion.length > 0 ? ' is-active' : ''}`}>
        <button
          id={`${idPanel}-btn`}
          ref={disparadorRef}
          type="button"
          className="area-filtro__trigger"
          aria-haspopup="true"
          aria-expanded={abierto}
          aria-controls={idPanel}
          title={texto}
          onClick={() => setAbierto((v) => !v)}
        >
          <span className="area-filtro__texto">{texto}</span>
          <ChevronDown size={14} className="area-filtro__chevron" aria-hidden="true" />
        </button>
        {seleccion.length > 0 && (
          <button type="button" className="area-filtro__clear" onClick={limpiar} aria-label="Quitar filtro de área" title="Quitar filtro de área">
            <X size={13} />
          </button>
        )}

        {abierto && (
          <div id={idPanel} className="area-filtro__panel" role="group" aria-label="Filtrar por área asignada">
            <div className="area-filtro__head">
              <button
                type="button"
                role="checkbox"
                aria-checked={seleccion.length === 0}
                className="area-filtro__opcion is-todas"
                onClick={limpiar}
              >
                <Casilla marcada={seleccion.length === 0} />
                <span className="area-filtro__nombre">Todas las áreas</span>
              </button>
              {seleccion.length > 0 && (
                <button type="button" className="area-filtro__limpiar" onClick={limpiar}>
                  Limpiar
                </button>
              )}
            </div>

            <div className="area-filtro__lista">
              {opciones.length === 0 && sinArea === null && (
                <p className="area-filtro__vacio">No hay áreas en esta pestaña.</p>
              )}
              {opciones.map((o) => {
                const marcada = seleccion.includes(o.value);
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="checkbox"
                    aria-checked={marcada}
                    className={`area-filtro__opcion${o.count === 0 ? ' is-empty' : ''}`}
                    onClick={() => alternar(o.value)}
                  >
                    <Casilla marcada={marcada} />
                    <span className="area-filtro__nombre">{o.label}</span>
                    <span className="area-filtro__count">{o.count}</span>
                  </button>
                );
              })}
              {sinArea !== null && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={seleccion.includes(SIN_AREA)}
                  className={`area-filtro__opcion is-sin-area${sinArea === 0 ? ' is-empty' : ''}`}
                  onClick={() => alternar(SIN_AREA)}
                  title="Ítems sin área guardada: la tabla les muestra el área por defecto del módulo"
                >
                  <Casilla marcada={seleccion.includes(SIN_AREA)} />
                  <span className="area-filtro__nombre">
                    Sin área asignada
                    <small>Muestran el área por defecto del módulo</small>
                  </span>
                  <span className="area-filtro__count">{sinArea}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
