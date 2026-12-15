import { Check, Layers } from 'lucide-react';
import { CATEGORIAS_OPERACION } from '../../utils/prestamosMultiCategoria';
import './SelectorMultiCategoria.css';

/**
 * Selector multi-categoría mediante chips toggleables.
 * Permite activar 1, varias o todas las categorías simultáneamente
 * sin alterar los ítems ya agregados en el carrito.
 */
export default function SelectorMultiCategoria({
  categoriasActivas = [],
  counts = {},
  onToggleCategoria,
  onSelectTodas,
}) {
  const safeActivas = Array.isArray(categoriasActivas) ? categoriasActivas : [];
  const todasActivas = CATEGORIAS_OPERACION.every((cat) => safeActivas.includes(cat.key));
  const totalDisp = Number(counts?.total ?? 0);

  return (
    <div className="siga-multicat" role="group" aria-label="Categorías de inventario">
      <div className="siga-multicat__top">
        <span className="siga-multicat__hint">
          <Layers size={13} aria-hidden="true" />
          <span>Puedes activar varias categorías a la vez sin perder lo que ya agregaste</span>
        </span>
      </div>

      <div className="siga-multicat__chips">
        <button
          type="button"
          className={`siga-multicat__chip is-all${todasActivas ? ' is-active' : ''}`}
          aria-pressed={todasActivas}
          onClick={() => onSelectTodas?.()}
          title="Mostrar todas las categorías disponibles en el buscador"
        >
          {todasActivas && <Check size={12} strokeWidth={3} aria-hidden="true" />}
          <span>Todas</span>
          <span className="siga-multicat__count">{totalDisp}</span>
        </button>

        {CATEGORIAS_OPERACION.map((cat) => {
          const activa = safeActivas.includes(cat.key);
          const count = Number(counts?.[cat.key] ?? 0);
          const deshabilitarUnico = activa && safeActivas.length === 1;

          return (
            <button
              key={cat.key}
              type="button"
              className={`siga-multicat__chip is-${cat.key}${activa ? ' is-active' : ''}`}
              aria-pressed={activa}
              onClick={() => onToggleCategoria?.(cat.key)}
              title={
                deshabilitarUnico
                  ? `Debe quedar al menos una categoría activa (${cat.label})`
                  : activa
                  ? `Ocultar ${cat.label} del buscador`
                  : `Incluir ${cat.label} en el buscador`
              }
            >
              <span className="siga-multicat__dot" style={{ backgroundColor: cat.color }} aria-hidden="true" />
              <span>{cat.label}</span>
              <span className="siga-multicat__count">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
