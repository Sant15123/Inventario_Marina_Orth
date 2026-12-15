import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Check, PackageX } from 'lucide-react';
import './ItemSearchPicker.css';

const normalizar = (texto) =>
  String(texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Selector con buscador y filtro de stock (SIGA-FMO).
 * Reemplaza los <select> largos de "Nuevo Préstamo" y "Entregar Consumible".
 *
 * options: [{ value, label, code?, detail?, stock (número), stockText?, disabled?, searchText? }]
 * - Busca por todas las palabras escritas (sin importar tildes ni mayúsculas) en
 *   código, nombre y searchText (p. ej. placas y seriales de las unidades).
 * - Filtro: "Con stock" (por defecto) o "Todos". Los ítems sin stock se ven pero no se pueden elegir.
 */
export default function ItemSearchPicker({
  options = [],
  value = '',
  onChange,
  placeholder = 'Buscar por código, nombre, placa o serial…',
  required = false,
  disabled = false,
  soloConStockInicial = true,
  ocultarSeleccionado = false,
  textoVacio = 'No hay ítems que coincidan con la búsqueda.',
  unidadPlural = 'ítems',
}) {
  const [consulta, setConsulta] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [soloConStock, setSoloConStock] = useState(soloConStockInicial);
  const [resaltadoValor, setResaltadoValor] = useState(null);
  const contenedorRef = useRef(null);
  const inputRef = useRef(null);
  const listaRef = useRef(null);

  const indexadas = useMemo(
    () =>
      options.map((op) => ({
        ...op,
        _sinStock: Boolean(op.disabled) || !(Number(op.stock) > 0),
        _texto: normalizar([op.code, op.label, op.detail, op.searchText].filter(Boolean).join(' ')),
      })),
    [options]
  );

  const totalConStock = useMemo(() => indexadas.filter((op) => !op._sinStock).length, [indexadas]);

  const visibles = useMemo(() => {
    const palabras = normalizar(consulta).split(' ').filter(Boolean);
    return indexadas.filter((op) => {
      if (soloConStock && op._sinStock) return false;
      return palabras.every((p) => op._texto.includes(p));
    });
  }, [indexadas, consulta, soloConStock]);

  const seleccionada = useMemo(
    () => indexadas.find((op) => String(op.value) === String(value)) || null,
    [indexadas, value]
  );

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  // Opción resaltada (teclado / ratón); si ya no está visible, la primera con stock
  const resaltado = (() => {
    const actual = visibles.findIndex((op) => String(op.value) === String(resaltadoValor) && !op._sinStock);
    if (actual >= 0) return actual;
    return visibles.findIndex((op) => !op._sinStock); // -1 si ninguna se puede elegir
  })();
  const setResaltado = (idx) => setResaltadoValor(visibles[idx]?.value ?? null);

  useEffect(() => {
    if (!abierto || !listaRef.current) return;
    const el = listaRef.current.querySelector(`[data-idx="${resaltado}"]`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [resaltado, abierto]);

  const elegir = (op) => {
    if (!op || op._sinStock) return;
    onChange?.(op.value, op);
    setConsulta('');
    setAbierto(false);
  };

  const moverResaltado = (paso) => {
    if (visibles.length === 0) return;
    let i = resaltado;
    for (let n = 0; n < visibles.length; n += 1) {
      i = (i + paso + visibles.length) % visibles.length;
      if (!visibles[i]._sinStock) break;
    }
    setResaltado(i);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!abierto) setAbierto(true);
      else moverResaltado(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moverResaltado(-1);
    } else if (e.key === 'Enter') {
      // Nunca enviar el formulario desde el buscador
      e.preventDefault();
      if (abierto) elegir(visibles[resaltado]);
      else setAbierto(true);
    } else if (e.key === 'Escape') {
      if (abierto || consulta) {
        e.preventDefault();
        e.stopPropagation();
        setAbierto(false);
        setConsulta('');
      }
    }
  };

  return (
    <div className={`siga-picker${disabled ? ' is-disabled' : ''}`} ref={contenedorRef}>
      <div className="siga-picker__bar">
        <div className={`siga-picker__search${abierto ? ' is-open' : ''}`}>
          <Search size={15} className="siga-picker__icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={consulta}
            disabled={disabled}
            placeholder={placeholder}
            onFocus={() => setAbierto(true)}
            onClick={() => setAbierto(true)}
            onChange={(e) => {
              setConsulta(e.target.value);
              setAbierto(true);
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded={abierto}
            aria-autocomplete="list"
            autoComplete="off"
          />
          {consulta && (
            <button
              type="button"
              className="siga-picker__clear"
              aria-label="Borrar búsqueda"
              onClick={() => {
                setConsulta('');
                inputRef.current?.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="siga-picker__toggle" role="group" aria-label="Filtrar por stock">
          <button
            type="button"
            className={soloConStock ? 'is-active' : ''}
            aria-pressed={soloConStock}
            onClick={() => setSoloConStock(true)}
          >
            Con stock <span>{totalConStock}</span>
          </button>
          <button
            type="button"
            className={!soloConStock ? 'is-active' : ''}
            aria-pressed={!soloConStock}
            onClick={() => setSoloConStock(false)}
          >
            Todos <span>{indexadas.length}</span>
          </button>
        </div>
      </div>

      {/* Validación nativa del formulario (equivale al "required" del select) */}
      {required && (
        <input
          className="siga-picker__required"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value || ''}
          onChange={() => {}}
          onFocus={() => inputRef.current?.focus()}
        />
      )}

      {!ocultarSeleccionado && seleccionada && !abierto && (
        <div className="siga-picker__selected">
          <Check size={15} className="siga-picker__check" aria-hidden="true" />
          <div className="siga-picker__selected-text">
            {seleccionada.badge?.text ? (
              <span className={`siga-picker__cat-badge is-${seleccionada.badge.tone || 'default'}`}>
                {seleccionada.badge.text}
              </span>
            ) : null}
            {seleccionada.code ? <span className="siga-picker__code">{seleccionada.code}</span> : null}
            <span className="siga-picker__label">{seleccionada.label}</span>
          </div>
          {seleccionada.stockText ? <span className="siga-picker__stock">{seleccionada.stockText}</span> : null}
          <button
            type="button"
            className="siga-picker__change"
            onClick={() => {
              setAbierto(true);
              inputRef.current?.focus();
            }}
          >
            Cambiar
          </button>
        </div>
      )}

      {abierto && (
        <div className="siga-picker__panel">
          <div className="siga-picker__count">
            {visibles.length} de {soloConStock ? totalConStock : indexadas.length} {unidadPlural}
            {soloConStock && totalConStock < indexadas.length ? ' con stock' : ''}
          </div>
          {visibles.length === 0 ? (
            <div className="siga-picker__empty">
              <PackageX size={18} aria-hidden="true" />
              <span>{textoVacio}</span>
              {soloConStock && totalConStock < indexadas.length && (
                <button type="button" onClick={() => setSoloConStock(false)}>
                  Ver también los que no tienen stock
                </button>
              )}
            </div>
          ) : (
            <ul className="siga-picker__list" role="listbox" ref={listaRef}>
              {visibles.map((op, idx) => {
                const activa = String(op.value) === String(value);
                return (
                  <li
                    key={op.value}
                    data-idx={idx}
                    role="option"
                    aria-selected={activa}
                    aria-disabled={op._sinStock}
                    className={[
                      'siga-picker__option',
                      idx === resaltado ? 'is-highlighted' : '',
                      activa ? 'is-selected' : '',
                      op._sinStock ? 'is-out' : '',
                    ].join(' ')}
                    onMouseEnter={() => !op._sinStock && setResaltado(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => elegir(op)}
                  >
                    <div className="siga-picker__option-main">
                      {op.badge?.text ? (
                        <span className={`siga-picker__cat-badge is-${op.badge.tone || 'default'}`}>
                          {op.badge.text}
                        </span>
                      ) : null}
                      {op.code ? <span className="siga-picker__code">{op.code}</span> : null}
                      <span className="siga-picker__label">{op.label}</span>
                      {op.detail ? <span className="siga-picker__detail">{op.detail}</span> : null}
                    </div>
                    <span className={`siga-picker__stock${op._sinStock ? ' is-out' : ''}`}>
                      {op._sinStock ? 'Agotado' : op.stockText}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
