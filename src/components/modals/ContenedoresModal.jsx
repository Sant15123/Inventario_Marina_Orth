import React, { useState, useMemo } from 'react';
import {
  X,
  Package,
  Plus,
  Layers,
  Search,
  Trash2,
  Edit3,
  Check,
  Sparkles,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import {
  ESTANTES_VALIDOS,
  FILAS_VALIDAS,
  COLUMNAS_SUGERIDAS,
  CAJAS_SUGERIDAS,
  MAX_LOTE_CONTENEDORES,
  formatUbicacionEstante,
  normalizeUbicacionEstante,
  needsUbicacionNormalization,
  describeUbicacionEstante,
  generateContenedoresLote,
  sortContenedoresNatural,
} from '../../utils/ubicacionEstante';
import {
  createContenedor,
  createContenedoresLote,
  updateContenedor,
  deleteContenedor,
  normalizarUbicacionesInventario,
} from '../../services/contenedoresService';
import { buildSedeOptions } from '../../utils/sedeUtils';
import { useToast } from '../../context/ToastContext';

const ESTANTES_FILTRO = ['Todos', ...ESTANTES_VALIDOS];

/**
 * Modal de Gestión de Contenedores de Estante (SIGA-FMO).
 * Permite crear contenedores individuales o en lote (D3-1.1 .. D3-4.3),
 * visualizar su uso actual, editar etiquetas, eliminar y normalizar espacios heredados en lote.
 */
export default function ContenedoresModal({
  isOpen,
  onClose,
  contenedores = [],
  sedes = ['Medellín'],
  allInventoryItems = [],
  onContenedoresChanged,
  onInventoryNormalized,
}) {
  const { showSuccess, showError, showInfo, showConfirmAction } = useToast();

  // Pestaña interna de creación: 'individual' | 'lote'
  const [createTab, setCreateTab] = useState('individual');

  // --- Estado pestaña Individual ---
  const [estanteInd, setEstanteInd] = useState('D');
  const [filaInd, setFilaInd] = useState(3);
  const [columnaModeInd, setColumnaModeInd] = useState('4'); // '' = Sin subdivisión, '1'..'8', 'otro'
  const [columnaOtroInd, setColumnaOtroInd] = useState('9');
  const [cajaModeInd, setCajaModeInd] = useState('3'); // '' = Sin caja, '1'..'5', 'otro'
  const [cajaOtroInd, setCajaOtroInd] = useState('6');
  const [modoEspecial, setModoEspecial] = useState(false);
  const [codigoEspecial, setCodigoEspecial] = useState('');
  const [etiquetaInd, setEtiquetaInd] = useState('');
  const [sedeInd, setSedeInd] = useState(() => (Array.isArray(sedes) && sedes[0]) || 'Medellín');
  const [savingInd, setSavingInd] = useState(false);

  // --- Estado pestaña En lote ---
  const [estanteLote, setEstanteLote] = useState('D');
  const [filaDesdeLote, setFilaDesdeLote] = useState(3);
  const [filaHastaLote, setFilaHastaLote] = useState(3);
  const [columnasModeLote, setColumnasModeLote] = useState('4'); // '0' = Sin columnas, '1'..'8', 'otro'
  const [columnasOtroLote, setColumnasOtroLote] = useState('9');
  const [cajasModeLote, setCajasModeLote] = useState('3'); // '0' = Sin cajas, '1'..'5', 'otro'
  const [cajasOtroLote, setCajasOtroLote] = useState('6');
  const [etiquetaLote, setEtiquetaLote] = useState('');
  const [sedeLote, setSedeLote] = useState(() => (Array.isArray(sedes) && sedes[0]) || 'Medellín');
  const [savingLote, setSavingLote] = useState(false);

  // --- Catálogo y edición en lista ---
  const [searchCat, setSearchCat] = useState('');
  const [filterEstanteCat, setFilterEstanteCat] = useState('Todos');
  const [editingId, setEditingId] = useState(null);
  const [editEtiqueta, setEditEtiqueta] = useState('');
  const [editSede, setEditSede] = useState('Medellín');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [normalizingBatch, setNormalizingBatch] = useState(false);

  const sedesOptions = useMemo(() => buildSedeOptions(sedes, sedeInd), [sedes, sedeInd]);

  const existingCodesSet = useMemo(() => {
    const set = new Set();
    for (const c of Array.isArray(contenedores) ? contenedores : []) {
      const code = normalizeUbicacionEstante(c?.codigo || '');
      if (code) set.add(code.toLowerCase());
    }
    return set;
  }, [contenedores]);

  // Conteo de ítems actuales asignados por código normalizado + detección de ubicaciones con espacios
  const { usageMap, itemsWithSpacesCount } = useMemo(() => {
    const counts = new Map();
    let dirtyCount = 0;

    for (const item of Array.isArray(allInventoryItems) ? allInventoryItems : []) {
      if (!item || typeof item !== 'object') continue;
      const rawLoc = item._ubicacionEstanteRaw ?? item.ubicacion_estante ?? item.ubicacion_especifica ?? item.ubicacion ?? '';
      if (!rawLoc || !String(rawLoc).trim()) continue;

      if (needsUbicacionNormalization(rawLoc)) {
        dirtyCount += 1;
      }
      const norm = normalizeUbicacionEstante(rawLoc);
      if (norm) {
        const key = norm.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }

    return { usageMap: counts, itemsWithSpacesCount: dirtyCount };
  }, [allInventoryItems]);

  // Código en vivo pestaña Individual
  const resolvedColInd = useMemo(() => {
    if (!columnaModeInd) return null;
    const val = columnaModeInd === 'otro' ? parseInt(columnaOtroInd, 10) : parseInt(columnaModeInd, 10);
    return Number.isInteger(val) && val > 0 ? val : null;
  }, [columnaModeInd, columnaOtroInd]);

  const resolvedCajaInd = useMemo(() => {
    if (!resolvedColInd || !cajaModeInd) return null;
    const val = cajaModeInd === 'otro' ? parseInt(cajaOtroInd, 10) : parseInt(cajaModeInd, 10);
    return Number.isInteger(val) && val > 0 ? val : null;
  }, [resolvedColInd, cajaModeInd, cajaOtroInd]);

  const previewCodeInd = useMemo(() => {
    if (modoEspecial) {
      return normalizeUbicacionEstante(codigoEspecial);
    }
    return formatUbicacionEstante({
      estante: estanteInd,
      fila: filaInd,
      columna: resolvedColInd,
      caja: resolvedCajaInd,
    });
  }, [modoEspecial, codigoEspecial, estanteInd, filaInd, resolvedColInd, resolvedCajaInd]);

  const previewIndExists = useMemo(
    () => Boolean(previewCodeInd && existingCodesSet.has(previewCodeInd.toLowerCase())),
    [previewCodeInd, existingCodesSet]
  );

  // Vista previa en vivo pestaña En lote
  const resolvedColsLote = useMemo(() => {
    if (columnasModeLote === '0' || columnasModeLote === '') return 0;
    const val = columnasModeLote === 'otro' ? parseInt(columnasOtroLote, 10) : parseInt(columnasModeLote, 10);
    return Number.isInteger(val) && val > 0 ? val : 0;
  }, [columnasModeLote, columnasOtroLote]);

  const resolvedCajasLote = useMemo(() => {
    if (resolvedColsLote <= 0 || cajasModeLote === '0' || cajasModeLote === '') return 0;
    const val = cajasModeLote === 'otro' ? parseInt(cajasOtroLote, 10) : parseInt(cajasModeLote, 10);
    return Number.isInteger(val) && val > 0 ? val : 0;
  }, [resolvedColsLote, cajasModeLote, cajasOtroLote]);

  const lotePreview = useMemo(() => {
    try {
      const fStart = Math.min(filaDesdeLote, filaHastaLote);
      const fEnd = Math.max(filaDesdeLote, filaHastaLote);
      const generated = generateContenedoresLote({
        estante: estanteLote,
        filaInicio: fStart,
        filaFin: fEnd,
        columnas: resolvedColsLote,
        cajas: resolvedCajasLote,
        sede: sedeLote,
        etiqueta: etiquetaLote,
      });

      const items = generated.map((g) => ({
        ...g,
        alreadyExists: existingCodesSet.has(g.codigo.toLowerCase()),
      }));
      const newCount = items.filter((i) => !i.alreadyExists).length;
      const existingCount = items.length - newCount;

      return {
        error: null,
        items,
        newCount,
        existingCount,
        firstCode: items[0]?.codigo || '',
        lastCode: items[items.length - 1]?.codigo || '',
      };
    } catch (err) {
      return {
        error: err.message,
        items: [],
        newCount: 0,
        existingCount: 0,
        firstCode: '',
        lastCode: '',
      };
    }
  }, [estanteLote, filaDesdeLote, filaHastaLote, resolvedColsLote, resolvedCajasLote, sedeLote, etiquetaLote, existingCodesSet]);

  const filteredCatalog = useMemo(() => {
    const safe = Array.isArray(contenedores) ? [...contenedores].sort(sortContenedoresNatural) : [];
    const rawTerm = String(searchCat || '').trim().toLowerCase();
    const compactTerm = normalizeUbicacionEstante(searchCat || '').toLowerCase();

    return safe.filter((c) => {
      if (!c) return false;
      const code = normalizeUbicacionEstante(c.codigo || '');
      const est = String(c.estante || '').toUpperCase() || code.charAt(0).toUpperCase();
      if (filterEstanteCat !== 'Todos' && est !== filterEstanteCat) {
        return false;
      }
      if (!rawTerm) return true;
      const codeLow = code.toLowerCase();
      const labelLow = String(c.etiqueta || '').toLowerCase();
      const descLow = describeUbicacionEstante(code).toLowerCase();
      return (
        codeLow.includes(rawTerm) ||
        (compactTerm && codeLow.includes(compactTerm)) ||
        labelLow.includes(rawTerm) ||
        descLow.includes(rawTerm)
      );
    });
  }, [contenedores, searchCat, filterEstanteCat]);

  if (!isOpen) return null;

  const handleCrearIndividual = async (e) => {
    e.preventDefault();
    if (!previewCodeInd) {
      showError('Validación', 'Ingresa o selecciona un código de contenedor válido.');
      return;
    }
    if (previewIndExists) {
      showInfo('Contenedor ya registrado', `El contenedor ${previewCodeInd} ya existe en el catálogo.`, {
        type: 'warning',
        iconType: 'alert',
      });
      return;
    }

    setSavingInd(true);
    try {
      await createContenedor({
        codigo: previewCodeInd,
        etiqueta: etiquetaInd.trim() || null,
        sede: sedeInd || 'Medellín',
      });
      showSuccess('Contenedor creado', `${previewCodeInd} quedó disponible en el catálogo para todos los formularios.`);
      setEtiquetaInd('');
      if (modoEspecial) setCodigoEspecial('');
      if (typeof onContenedoresChanged === 'function') {
        await onContenedoresChanged();
      }
    } catch (err) {
      showError('Error al crear contenedor', err.message || 'No se pudo guardar el contenedor.');
    } finally {
      setSavingInd(false);
    }
  };

  const handleCrearLote = async () => {
    if (lotePreview.error) {
      showError('Lote inválido', lotePreview.error);
      return;
    }
    if (lotePreview.items.length === 0) return;

    setSavingLote(true);
    try {
      const result = await createContenedoresLote(lotePreview.items);
      const { createdCount, skippedCount } = result;
      if (createdCount === 0 && skippedCount > 0) {
        showInfo(
          'Contenedores ya existentes',
          `Los ${skippedCount} contenedores del rango ${lotePreview.firstCode} → ${lotePreview.lastCode} ya existían y se omitieron.`,
          { type: 'warning', iconType: 'alert' }
        );
      } else {
        showSuccess(
          'Lote generado',
          `Se crearon ${createdCount} contenedores nuevos${skippedCount > 0 ? ` (${skippedCount} existentes omitidos)` : ''}.`
        );
      }
      if (typeof onContenedoresChanged === 'function') {
        await onContenedoresChanged();
      }
    } catch (err) {
      showError('Error al generar lote', err.message || 'No fue posible crear los contenedores en lote.');
    } finally {
      setSavingLote(false);
    }
  };

  const handleSaveEdit = async (c) => {
    setSavingEdit(true);
    try {
      await updateContenedor(c.id, {
        etiqueta: editEtiqueta.trim() || null,
        sede: editSede || 'Medellín',
      });
      setEditingId(null);
      showSuccess('Contenedor actualizado', `Se actualizaron los datos de ${c.codigo}.`);
      if (typeof onContenedoresChanged === 'function') {
        await onContenedoresChanged();
      }
    } catch (err) {
      showError('Error al actualizar', err.message || 'No se pudo actualizar el contenedor.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = (c) => {
    const usageCount = usageMap.get(normalizeUbicacionEstante(c.codigo).toLowerCase()) || 0;
    const msg =
      usageCount > 0
        ? `¿Eliminar el contenedor ${c.codigo}? Actualmente hay ${usageCount} ítem(s) en inventario asignados a esta ubicación (los ítems conservarán el texto de su ubicación, pero dejará de aparecer como contenedor predefinido).`
        : `¿Eliminar permanentemente el contenedor ${c.codigo} del catálogo?`;

    showConfirmAction({
      title: `¿Eliminar contenedor ${c.codigo}?`,
      subtitle: 'Catálogo de Contenedores · SIGA-FMO',
      message: msg,
      confirmText: 'Eliminar contenedor',
      cancelText: 'Cancelar',
      isDanger: true,
      onConfirm: async () => {
        setDeletingId(c.id);
        try {
          await deleteContenedor(c.id);
          showSuccess('Contenedor eliminado', `${c.codigo} fue retirado del catálogo.`);
          if (typeof onContenedoresChanged === 'function') {
            await onContenedoresChanged();
          }
        } catch (err) {
          showError('No se pudo eliminar', err.message || 'Ocurrió un error al eliminar el contenedor.');
        } finally {
          setDeletingId(null);
        }
      },
    });
  };

  const handleNormalizarInventario = async () => {
    setNormalizingBatch(true);
    try {
      const res = await normalizarUbicacionesInventario();
      showSuccess(
        'Ubicaciones normalizadas',
        `Se corrigieron ${res.updatedCount} registro(s) con espacios extra${res.failedCount > 0 ? ` (${res.failedCount} sin permiso/fallidos)` : ''}.`
      );
      if (typeof onInventoryNormalized === 'function') {
        await onInventoryNormalized();
      }
    } catch (err) {
      showError('Error al normalizar', err.message || 'No se pudieron normalizar las ubicaciones.');
    } finally {
      setNormalizingBatch(false);
    }
  };

  return (
    <div
      className="contenedores-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Gestión de Contenedores y Estantes"
    >
      <div className="contenedores-modal-dialog" onClick={(e) => e.stopPropagation()} translate="no">
        {/* Header institucional */}
        <div className="contenedores-modal-header">
          <div className="contenedores-modal-header-left">
            <div className="contenedores-modal-header-icon">
              <Package size={20} />
            </div>
            <div>
              <h3 className="contenedores-modal-title">Contenedores y Estantes SIGA-FMO</h3>
              <p className="contenedores-modal-subtitle">
                Nomenclatura estandarizada [Estante][Fila]-[Columna].[Caja] · ej. D3-4.3
              </p>
            </div>
          </div>
          <button
            type="button"
            className="contenedores-modal-close"
            onClick={onClose}
            aria-label="Cerrar gestor de contenedores"
          >
            <X size={18} />
          </button>
        </div>

        {/* Cuerpo scrollable dividido en Creación + Catálogo */}
        <div className="contenedores-modal-body">
          {/* Bloque 1: Panel de Creación */}
          <section className="contenedores-section-card">
            <div className="contenedores-section-head">
              <h4 className="contenedores-section-heading">Crear contenedores</h4>
              <div className="contenedores-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={createTab === 'individual'}
                  onClick={() => setCreateTab('individual')}
                  className={`contenedores-mode-tab${createTab === 'individual' ? ' active' : ''}`}
                >
                  <Plus size={14} />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={createTab === 'lote'}
                  onClick={() => setCreateTab('lote')}
                  className={`contenedores-mode-tab${createTab === 'lote' ? ' active' : ''}`}
                >
                  <Layers size={14} />
                  <span>En lote</span>
                </button>
              </div>
            </div>

            {createTab === 'individual' ? (
              <form onSubmit={handleCrearIndividual} className="contenedores-create-form">
                <div className="contenedores-special-toggle-row">
                  <label className="contenedores-toggle-label">
                    <input
                      type="checkbox"
                      checked={modoEspecial}
                      onChange={(e) => setModoEspecial(e.target.checked)}
                    />
                    <span>Ubicación especial / personalizada (texto libre normalizado)</span>
                  </label>
                </div>

                {modoEspecial ? (
                  <div className="contenedores-grid-3">
                    <div>
                      <label className="contenedores-field-label">Código / Nombre especial *</label>
                      <input
                        type="text"
                        value={codigoEspecial}
                        onChange={(e) => setCodigoEspecial(e.target.value)}
                        placeholder="Ej. D6 - Caja Transparente"
                        className="contenedores-input"
                        maxLength={80}
                        required
                      />
                    </div>
                    <div>
                      <label className="contenedores-field-label">Etiqueta / Referencia</label>
                      <input
                        type="text"
                        value={etiquetaInd}
                        onChange={(e) => setEtiquetaInd(e.target.value)}
                        placeholder="Ej. Sensores y módulos"
                        className="contenedores-input"
                        maxLength={80}
                      />
                    </div>
                    <div>
                      <label className="contenedores-field-label">Sede</label>
                      <select
                        value={sedeInd}
                        onChange={(e) => setSedeInd(e.target.value)}
                        className="contenedores-input"
                      >
                        {sedesOptions.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="contenedores-grid-4">
                      <div>
                        <label className="contenedores-field-label">Estante (A–G)</label>
                        <select
                          value={estanteInd}
                          onChange={(e) => setEstanteInd(e.target.value)}
                          className="contenedores-input"
                        >
                          {ESTANTES_VALIDOS.map((e) => (
                            <option key={e} value={e}>Estante {e}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="contenedores-field-label">Fila (1–6)</label>
                        <select
                          value={filaInd}
                          onChange={(e) => setFilaInd(Number(e.target.value))}
                          className="contenedores-input"
                        >
                          {FILAS_VALIDAS.map((f) => (
                            <option key={f} value={f}>Fila {f}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="contenedores-field-label">Columna</label>
                        <div className="contenedores-split-input">
                          <select
                            value={columnaModeInd}
                            onChange={(e) => setColumnaModeInd(e.target.value)}
                            className="contenedores-input"
                          >
                            <option value="">Sin subdivisión</option>
                            {COLUMNAS_SUGERIDAS.map((c) => (
                              <option key={c} value={String(c)}>Columna {c}</option>
                            ))}
                            <option value="otro">Otro número...</option>
                          </select>
                          {columnaModeInd === 'otro' && (
                            <input
                              type="number"
                              min="1"
                              max="99"
                              value={columnaOtroInd}
                              onChange={(e) => setColumnaOtroInd(e.target.value)}
                              className="contenedores-input contenedores-mini-num"
                              aria-label="Número de columna personalizado"
                            />
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="contenedores-field-label">Caja (arriba → abajo)</label>
                        <div className="contenedores-split-input">
                          <select
                            value={resolvedColInd ? cajaModeInd : ''}
                            onChange={(e) => setCajaModeInd(e.target.value)}
                            disabled={!resolvedColInd}
                            className="contenedores-input"
                          >
                            <option value="">Sin caja</option>
                            {CAJAS_SUGERIDAS.map((c) => (
                              <option key={c} value={String(c)}>Caja {c}</option>
                            ))}
                            <option value="otro">Otro número...</option>
                          </select>
                          {resolvedColInd && cajaModeInd === 'otro' && (
                            <input
                              type="number"
                              min="1"
                              max="99"
                              value={cajaOtroInd}
                              onChange={(e) => setCajaOtroInd(e.target.value)}
                              className="contenedores-input contenedores-mini-num"
                              aria-label="Número de caja personalizado"
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="contenedores-grid-2">
                      <div>
                        <label className="contenedores-field-label">Etiqueta / Referencia (opcional)</label>
                        <input
                          type="text"
                          value={etiquetaInd}
                          onChange={(e) => setEtiquetaInd(e.target.value)}
                          placeholder="Ej. Sensores y módulos, Cables USB"
                          className="contenedores-input"
                          maxLength={80}
                        />
                      </div>
                      <div>
                        <label className="contenedores-field-label">Sede</label>
                        <select
                          value={sedeInd}
                          onChange={(e) => setSedeInd(e.target.value)}
                          className="contenedores-input"
                        >
                          {sedesOptions.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div className="contenedores-preview-bar">
                  <div className="contenedores-preview-info">
                    <span className="contenedores-preview-badge">
                      📦 {previewCodeInd || '---'}
                    </span>
                    <span className="contenedores-preview-desc">
                      {previewCodeInd ? describeUbicacionEstante(previewCodeInd) : 'Configura un código válido'}
                    </span>
                    {previewIndExists && (
                      <span className="contenedores-exists-tag">Ya existe</span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingInd || !previewCodeInd || previewIndExists}
                    className="contenedores-primary-btn"
                  >
                    {savingInd ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                    <span>Crear contenedor</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="contenedores-create-form">
                <div className="contenedores-grid-4">
                  <div>
                    <label className="contenedores-field-label">Estante (A–G)</label>
                    <select
                      value={estanteLote}
                      onChange={(e) => setEstanteLote(e.target.value)}
                      className="contenedores-input"
                    >
                      {ESTANTES_VALIDOS.map((e) => (
                        <option key={e} value={e}>Estante {e}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="contenedores-field-label">Fila (Desde – Hasta)</label>
                    <div className="contenedores-range-row">
                      <select
                        value={filaDesdeLote}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setFilaDesdeLote(v);
                          if (v > filaHastaLote) setFilaHastaLote(v);
                        }}
                        className="contenedores-input"
                        aria-label="Fila inicial"
                      >
                        {FILAS_VALIDAS.map((f) => (
                          <option key={f} value={f}>F{f}</option>
                        ))}
                      </select>
                      <span className="contenedores-range-sep">a</span>
                      <select
                        value={filaHastaLote}
                        onChange={(e) => setFilaHastaLote(Math.max(filaDesdeLote, Number(e.target.value)))}
                        className="contenedores-input"
                        aria-label="Fila final"
                      >
                        {FILAS_VALIDAS.filter((f) => f >= filaDesdeLote).map((f) => (
                          <option key={f} value={f}>F{f}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="contenedores-field-label">Cantidad de columnas</label>
                    <div className="contenedores-split-input">
                      <select
                        value={columnasModeLote}
                        onChange={(e) => setColumnasModeLote(e.target.value)}
                        className="contenedores-input"
                      >
                        <option value="0">Sin columnas</option>
                        {COLUMNAS_SUGERIDAS.map((c) => (
                          <option key={c} value={String(c)}>{c} {c === 1 ? 'columna' : 'columnas'}</option>
                        ))}
                        <option value="otro">Otro número...</option>
                      </select>
                      {columnasModeLote === 'otro' && (
                        <input
                          type="number"
                          min="1"
                          max="50"
                          value={columnasOtroLote}
                          onChange={(e) => setColumnasOtroLote(e.target.value)}
                          className="contenedores-input contenedores-mini-num"
                          aria-label="Cantidad de columnas personalizada"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="contenedores-field-label">Cajas por columna</label>
                    <div className="contenedores-split-input">
                      <select
                        value={resolvedColsLote > 0 ? cajasModeLote : '0'}
                        onChange={(e) => setCajasModeLote(e.target.value)}
                        disabled={resolvedColsLote <= 0}
                        className="contenedores-input"
                      >
                        <option value="0">Sin cajas</option>
                        {CAJAS_SUGERIDAS.map((c) => (
                          <option key={c} value={String(c)}>{c} {c === 1 ? 'caja' : 'cajas'}</option>
                        ))}
                        <option value="otro">Otro número...</option>
                      </select>
                      {resolvedColsLote > 0 && cajasModeLote === 'otro' && (
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={cajasOtroLote}
                          onChange={(e) => setCajasOtroLote(e.target.value)}
                          className="contenedores-input contenedores-mini-num"
                          aria-label="Cantidad de cajas personalizada"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="contenedores-grid-2">
                  <div>
                    <label className="contenedores-field-label">Etiqueta común (opcional)</label>
                    <input
                      type="text"
                      value={etiquetaLote}
                      onChange={(e) => setEtiquetaLote(e.target.value)}
                      placeholder="Ej. Cajas pequeñas Robótica"
                      className="contenedores-input"
                      maxLength={80}
                    />
                  </div>
                  <div>
                    <label className="contenedores-field-label">Sede</label>
                    <select
                      value={sedeLote}
                      onChange={(e) => setSedeLote(e.target.value)}
                      className="contenedores-input"
                    >
                      {sedesOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Vista previa en tiempo real del lote */}
                <div className="contenedores-lote-preview-panel">
                  {lotePreview.error ? (
                    <div className="contenedores-lote-error">
                      <AlertTriangle size={15} />
                      <span>{lotePreview.error} (máx. {MAX_LOTE_CONTENEDORES} por lote)</span>
                    </div>
                  ) : (
                    <>
                      <div className="contenedores-lote-summary">
                        <span>
                          <span>Se crearán </span>
                          <strong>{lotePreview.newCount}</strong>
                          <span> contenedores nuevos: </span>
                          <code>{lotePreview.firstCode}</code>
                          <span> → </span>
                          <code>{lotePreview.lastCode}</code>
                          {lotePreview.existingCount > 0 && (
                            <span> ({lotePreview.existingCount} ya existen y se omitirán)</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={handleCrearLote}
                          disabled={savingLote || lotePreview.newCount === 0}
                          className="contenedores-primary-btn"
                        >
                          {savingLote ? <Loader2 size={15} className="animate-spin" /> : <Layers size={15} />}
                          <span>
                            {lotePreview.newCount > 0
                              ? `Generar ${lotePreview.newCount} ${lotePreview.newCount === 1 ? 'contenedor' : 'contenedores'}`
                              : 'Todos ya existen'}
                          </span>
                        </button>
                      </div>

                      <div className="contenedores-lote-chips">
                        {lotePreview.items.map((item) => (
                          <span
                            key={item.codigo}
                            className={`contenedores-lote-chip${item.alreadyExists ? ' is-existing' : ' is-new'}`}
                            title={item.alreadyExists ? `${item.codigo} — Ya existe (se omitirá)` : `${item.codigo} — Nuevo`}
                          >
                            {item.codigo}
                            {item.alreadyExists && <span className="contenedores-lote-chip-mark">✓</span>}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Banner de normalización si hay registros en BD con espacios extra */}
          {itemsWithSpacesCount > 0 && (
            <div className="contenedores-normalize-banner">
              <div className="contenedores-normalize-banner-text">
                <Sparkles size={16} />
                <span>
                  Se detectaron <strong>{itemsWithSpacesCount}</strong> registros en inventario con espacios extra en su ubicación (ej. <code>D3 - 4.3</code>).
                </span>
              </div>
              <button
                type="button"
                onClick={handleNormalizarInventario}
                disabled={normalizingBatch}
                className="contenedores-normalize-btn"
              >
                {normalizingBatch ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>Normalizar espacios ({itemsWithSpacesCount} ítems)</span>
              </button>
            </div>
          )}

          {/* Bloque 2: Catálogo existente */}
          <section className="contenedores-section-card">
            <div className="contenedores-section-head">
              <h4 className="contenedores-section-heading">
                Catálogo de contenedores ({filteredCatalog.length})
              </h4>
              <div className="contenedores-catalog-controls">
                <div className="contenedores-search-box">
                  <Search size={14} />
                  <input
                    type="text"
                    value={searchCat}
                    onChange={(e) => setSearchCat(e.target.value)}
                    placeholder="Buscar código o etiqueta..."
                    className="contenedores-search-input"
                  />
                </div>
              </div>
            </div>

            <div className="contenedores-estante-pills">
              {ESTANTES_FILTRO.map((est) => (
                <button
                  key={est}
                  type="button"
                  onClick={() => setFilterEstanteCat(est)}
                  className={`contenedores-estante-pill${filterEstanteCat === est ? ' active' : ''}`}
                >
                  {est === 'Todos' ? 'Todos' : `Estante ${est}`}
                </button>
              ))}
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="contenedores-empty-list">
                No hay contenedores que coincidan con el filtro actual. Usa el panel superior para crear uno individual o generar un estante completo en lote.
              </div>
            ) : (
              <div className="contenedores-catalog-list">
                {filteredCatalog.map((c) => {
                  const normCode = normalizeUbicacionEstante(c.codigo);
                  const countUsed = usageMap.get(normCode.toLowerCase()) || 0;
                  const isEditingRow = editingId === c.id;

                  return (
                    <div key={c.id ?? normCode} className="contenedores-catalog-row">
                      <div className="contenedores-catalog-row-main">
                        <div className="contenedores-catalog-row-top">
                          <span className="contenedores-code-badge">📦 {normCode}</span>
                          {!isEditingRow && c.etiqueta && (
                            <span className="contenedores-etiqueta-text">{c.etiqueta}</span>
                          )}
                          <span className="contenedores-sede-pill">{c.sede || 'Medellín'}</span>
                          <span className={`contenedores-usage-pill${countUsed > 0 ? ' has-items' : ''}`}>
                            {countUsed} {countUsed === 1 ? 'ítem' : 'ítems'}
                          </span>
                        </div>
                        <div className="contenedores-catalog-row-desc">
                          {describeUbicacionEstante(normCode)}
                        </div>

                        {isEditingRow && (
                          <div className="contenedores-inline-edit">
                            <input
                              type="text"
                              value={editEtiqueta}
                              onChange={(e) => setEditEtiqueta(e.target.value)}
                              placeholder="Etiqueta o referencia..."
                              className="contenedores-input"
                            />
                            <select
                              value={editSede}
                              onChange={(e) => setEditSede(e.target.value)}
                              className="contenedores-input"
                            >
                              {buildSedeOptions(sedes, editSede).map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(c)}
                              disabled={savingEdit}
                              className="contenedores-mini-btn is-save"
                              title="Guardar cambios"
                            >
                              {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="contenedores-mini-btn"
                              title="Cancelar edición"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="contenedores-catalog-row-actions">
                        {!isEditingRow && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(c.id);
                              setEditEtiqueta(c.etiqueta || '');
                              setEditSede(c.sede || 'Medellín');
                            }}
                            className="contenedores-row-icon-btn"
                            title="Editar etiqueta o sede"
                            aria-label={`Editar ${normCode}`}
                          >
                            <Edit3 size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          disabled={deletingId === c.id}
                          className="contenedores-row-icon-btn is-danger"
                          title={`Eliminar ${normCode}`}
                          aria-label={`Eliminar ${normCode}`}
                        >
                          {deletingId === c.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
