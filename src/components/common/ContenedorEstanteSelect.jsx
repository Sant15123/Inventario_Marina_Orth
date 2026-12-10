import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Package, Search, ChevronDown, Plus, Check, Edit3, X } from 'lucide-react';
import {
  normalizeUbicacionEstante,
  describeUbicacionEstante,
  sortContenedoresNatural,
} from '../../utils/ubicacionEstante';

/**
 * Selector único con búsqueda (combobox) para elegir Contenedores de Estante (ej. D3-4.3 — Sensores).
 * - Preselecciona automáticamente el equivalente normalizado si el ítem traía espacios ("D3 - 4.3" -> "D3-4.3").
 * - Conserva ubicaciones heredadas/especiales para no perder datos al editar.
 * - Permite activar entrada personalizada o abrir el gestor de contenedores sin cerrar el formulario actual.
 */
export default function ContenedorEstanteSelect({
  value = '',
  onChange,
  contenedores = [],
  onOpenGestionContenedores,
  placeholder = 'Seleccionar contenedor (ej. D3-4.3)...',
  emptyLabel = 'Sin contenedor específico',
  allowEmpty = true,
  inputId,
}) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const normalizedValue = useMemo(() => normalizeUbicacionEstante(value || ''), [value]);

  const sortedOptions = useMemo(() => {
    const safe = Array.isArray(contenedores) ? contenedores : [];
    const map = new Map();
    for (const c of safe) {
      if (!c) continue;
      const code = normalizeUbicacionEstante(c.codigo || c.ubicacion_estante || c);
      if (!code) continue;
      const key = code.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: c.id ?? code,
          codigo: code,
          etiqueta: c.etiqueta ? String(c.etiqueta).trim() : '',
          sede: c.sede ? String(c.sede).trim() : '',
          isLegacy: false,
        });
      }
    }

    if (normalizedValue && !map.has(normalizedValue.toLowerCase())) {
      map.set(normalizedValue.toLowerCase(), {
        id: `legacy-${normalizedValue}`,
        codigo: normalizedValue,
        etiqueta: 'Ubicación actual del ítem',
        sede: '',
        isLegacy: true,
      });
    }

    return Array.from(map.values()).sort(sortContenedoresNatural);
  }, [contenedores, normalizedValue]);

  const selectedOption = useMemo(
    () => sortedOptions.find((opt) => opt.codigo.toLowerCase() === normalizedValue.toLowerCase()) || null,
    [sortedOptions, normalizedValue]
  );

  const filteredOptions = useMemo(() => {
    const rawTerm = String(searchTerm || '').trim().toLowerCase();
    const compactTerm = normalizeUbicacionEstante(searchTerm || '').toLowerCase();
    if (!rawTerm) return sortedOptions;
    return sortedOptions.filter((opt) => {
      const codeLow = opt.codigo.toLowerCase();
      const labelLow = String(opt.etiqueta || '').toLowerCase();
      const descLow = describeUbicacionEstante(opt.codigo).toLowerCase();
      return (
        codeLow.includes(rawTerm) ||
        (compactTerm && codeLow.includes(compactTerm)) ||
        labelLow.includes(rawTerm) ||
        descLow.includes(rawTerm)
      );
    });
  }, [sortedOptions, searchTerm]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
    } else {
      setSearchTerm('');
    }
  }, [open]);

  const selectValue = (nextCode) => {
    const clean = normalizeUbicacionEstante(nextCode || '');
    onChange?.(clean);
    setOpen(false);
    setCustomMode(false);
  };

  if (customMode) {
    return (
      <div ref={containerRef} className="contenedor-select-custom-wrap" translate="no">
        <div className="contenedor-select-custom-row">
          <input
            id={inputId}
            type="text"
            value={customDraft}
            onChange={(e) => setCustomDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                selectValue(customDraft);
              }
            }}
            onBlur={() => {
              const normalized = normalizeUbicacionEstante(customDraft);
              setCustomDraft(normalized);
              onChange?.(normalized);
            }}
            placeholder="Ej. D3-4.3 o D6 - Caja Transparente"
            className="contenedor-select-custom-input"
            autoComplete="off"
          />
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              selectValue(customDraft);
            }}
            className="contenedor-select-custom-btn is-apply"
            title="Aplicar y normalizar ubicación"
          >
            <Check size={14} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCustomMode(false);
            }}
            className="contenedor-select-custom-btn"
            title="Volver al selector de contenedores"
          >
            <X size={14} />
          </button>
        </div>
        <span className="contenedor-select-helper">
          Se normalizan automáticamente los espacios (ej. D3 - 4.3 → D3-4.3).
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="contenedor-select-root" translate="no">
      <div className="contenedor-select-control-row">
        <button
          id={inputId}
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
          className={`contenedor-select-trigger${open ? ' is-open' : ''}`}
          aria-expanded={open}
          title={normalizedValue ? describeUbicacionEstante(normalizedValue) : placeholder}
        >
          <span className="contenedor-select-trigger-left">
            <Package size={14} className="contenedor-select-trigger-icon" />
            {selectedOption ? (
              <span className="contenedor-select-trigger-value">
                <strong className="contenedor-select-code-pill">{selectedOption.codigo}</strong>
                {selectedOption.etiqueta && (
                  <span className="contenedor-select-label-text">— {selectedOption.etiqueta}</span>
                )}
              </span>
            ) : (
              <span className="contenedor-select-placeholder">{placeholder}</span>
            )}
          </span>
          <span className="contenedor-select-trigger-right">
            {allowEmpty && normalizedValue && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectValue('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    selectValue('');
                  }
                }}
                className="contenedor-select-clear-chip"
                title="Quitar contenedor"
                aria-label="Quitar contenedor"
              >
                <X size={12} />
              </span>
            )}
            <ChevronDown size={15} className={`contenedor-select-chevron${open ? ' is-rotated' : ''}`} />
          </span>
        </button>

        {typeof onOpenGestionContenedores === 'function' && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              onOpenGestionContenedores();
            }}
            className="contenedor-select-quick-new-btn"
            title="Crear o gestionar contenedores sin perder los datos del formulario"
          >
            <Plus size={14} />
            <span>Contenedor</span>
          </button>
        )}
      </div>

      {open && (
        <div className="contenedor-select-dropdown" role="listbox">
          <div className="contenedor-select-search-wrap">
            <Search size={14} className="contenedor-select-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por código o etiqueta (ej. D3-4.3)..."
              className="contenedor-select-search-input"
              autoComplete="off"
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          <div className="contenedor-select-options-list">
            {allowEmpty && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectValue('');
                }}
                className={`contenedor-select-option${!normalizedValue ? ' is-selected' : ''}`}
              >
                <span className="contenedor-select-option-empty">{emptyLabel}</span>
                {!normalizedValue && <Check size={14} className="contenedor-select-check" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="contenedor-select-no-results">
                No se encontraron contenedores para «{searchTerm}».
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = normalizedValue.toLowerCase() === opt.codigo.toLowerCase();
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      selectValue(opt.codigo);
                    }}
                    className={`contenedor-select-option${isSelected ? ' is-selected' : ''}`}
                    title={describeUbicacionEstante(opt.codigo)}
                  >
                    <div className="contenedor-select-option-main">
                      <span className="contenedor-select-option-top">
                        <span className="contenedor-select-code-pill">{opt.codigo}</span>
                        {opt.etiqueta && (
                          <span className="contenedor-select-option-etiqueta">
                            — {opt.etiqueta}
                          </span>
                        )}
                      </span>
                      <span className="contenedor-select-option-desc">
                        {describeUbicacionEstante(opt.codigo)}
                        {opt.sede ? ` · ${opt.sede}` : ''}
                      </span>
                    </div>
                    {isSelected && <Check size={14} className="contenedor-select-check" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="contenedor-select-footer">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setCustomDraft(normalizedValue || searchTerm);
                setOpen(false);
                setCustomMode(true);
              }}
              className="contenedor-select-footer-btn"
            >
              <Edit3 size={13} />
              <span>Escribir ubicación personalizada</span>
            </button>
            {typeof onOpenGestionContenedores === 'function' && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                  onOpenGestionContenedores();
                }}
                className="contenedor-select-footer-btn is-primary"
              >
                <Plus size={13} />
                <span>+ Nuevo contenedor</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
