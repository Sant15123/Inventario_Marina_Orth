import React, { useState, useEffect, useMemo, useRef } from 'react';
import ItemImageField from '../ItemImageField';
import {
  MODULO_IMAGEN,
  crearEstadoImagen,
  prepararImagenParaGuardar,
  descartarImagenSubida,
} from '../../services/itemImageService';
import { resolveNormalizedSede, buildSedeOptions } from '../../utils/sedeUtils';
import {
  X,
  Loader2,
} from 'lucide-react';
import { inventoryApi, pickMobiliarioPayload, isDuplicateCodeError, extractDuplicateCodeInfo } from '../../services/inventoryApi';
import { MODULE_CODE_DEFAULTS, extractCodePrefixAndPadding } from '../../utils/codeSequenceUtils';
import CodeCollisionBanner, { buildCollisionResolution } from '../common/CodeCollisionBanner';
import { useToast } from '../../context/ToastContext';
import ProgramAreaBadge, { ProgramAreaSelect } from '../common/ProgramAreaBadge';
import { getProgramHeaderTheme, getProgramTheme } from '../../utils/programThemes';
import ContenedorEstanteSelect from '../common/ContenedorEstanteSelect';
import { normalizeUbicacionEstante } from '../../utils/ubicacionEstante';

const CATEGORIAS_MOBILIARIO = [
  'Mesas y Escritorios',
  'Sillas y Bancos',
  'Archivadores y Lockers',
  'Estanterías',
  'Tableros',
  'Otros',
];

const SEDES_DEFAULT = ['Medellín', 'Santuario', 'Villa del Socorro'];

const MATERIALES_OPCIONES = [
  'Madera / MDF',
  'Metal / Acero',
  'Plástico / Polipropileno',
  'Malla / Ergonómico',
  'Mixto (Metal y Madera)',
  'Otro',
];

const CONDICIONES_FISICAS = [
  'Bueno',
  'Excelente / Nuevo',
  'Regular',
  'Requiere Reparación',
];

const ESTADOS_OPERATIVOS = [
  'Disponible',
  'En Uso',
  'Mantenimiento',
  'De Baja',
];

export default function ModalRegistroMobiliario({
  isOpen,
  onClose,
  onMobiliarioCreated,
  onMobiliarioSaved,
  muebleAEditar = null,
  sedes = SEDES_DEFAULT,
  onCollisionRefresh,
  contenedores = [],
  onOpenGestionContenedores,
}) {
  const { showNewItemSuccess, showEditSuccess, showError, showInfo } = useToast();

  const isEditing = Boolean(muebleAEditar);

  const [paso, setPaso] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPlaca, setLoadingPlaca] = useState(false);
  const [btnHover, setBtnHover] = useState(false);
  const [codeCollision, setCodeCollision] = useState(null);
  const [imagen, setImagen] = useState(() => crearEstadoImagen());
  const suggestedCodeRef = useRef('');
  const userEditedCodeRef = useRef(false);

  // Form State
  const initialForm = {
    id: '',
    codigo: '',
    placa: '',
    nombre: '',
    categoria: 'Mesas y Escritorios',
    condicion_fisica: 'Bueno',
    sede: resolveNormalizedSede(sedes[0] || 'Medellín', sedes, 'Medellín'),
    ubicacion: '',
    material: 'Madera / MDF',
    color: '',
    dimensiones: '',
    disponible: 1,
    cantidad: 1,
    area_proceso: 'General',
    responsable: '',
    estado_operativo: 'Disponible',
    fecha_adquisicion: new Date().toISOString().split('T')[0],
    proveedor: '',
    observaciones: '',
    en_contabilidad: false,
  };

  const [formData, setFormData] = useState(initialForm);
  const sedesOptions = useMemo(() => buildSedeOptions(sedes, formData.sede), [sedes, formData.sede]);

  // Sincronizar estado del formulario con muebleAEditar o autocompletar placa si es nuevo
  useEffect(() => {
    if (!isOpen) {
      setPaso(1);
      setFormData(initialForm);
      setCodeCollision(null);
      setImagen(crearEstadoImagen());
      suggestedCodeRef.current = '';
      userEditedCodeRef.current = false;
      return;
    }

    setCodeCollision(null);
    setImagen(crearEstadoImagen(muebleAEditar?.imagen_url));
    userEditedCodeRef.current = false;

    if (muebleAEditar) {
      setPaso(1);
      const placaReal = muebleAEditar.placa || muebleAEditar.codigo || muebleAEditar.id_referencia || muebleAEditar.code || '';
      const cantReal = Math.max(1, parseInt(muebleAEditar.cantidad ?? muebleAEditar.disponible ?? muebleAEditar.stock ?? 1, 10) || 1);
      setFormData({
        id: muebleAEditar.id || '',
        codigo: placaReal,
        placa: placaReal,
        nombre: muebleAEditar.nombre || muebleAEditar.elemento || muebleAEditar.material || muebleAEditar.name || '',
        categoria: muebleAEditar.categoria || muebleAEditar.subcategoria || muebleAEditar.category || 'Otros',
        material: muebleAEditar.material || muebleAEditar.material_fabricacion || 'Madera / MDF',
        color: muebleAEditar.color || '',
        dimensiones: muebleAEditar.dimensiones || '',
        sede: resolveNormalizedSede(muebleAEditar, sedes, sedes[0] || 'Medellín'),
        ubicacion: normalizeUbicacionEstante(muebleAEditar.ubicacion_especifica || muebleAEditar.ubicacion_estante || muebleAEditar.espacio || ''),
        condicion_fisica: muebleAEditar.estado_conservacion || muebleAEditar.condicion_fisica || muebleAEditar.estado || muebleAEditar.condicion || 'Bueno',
        disponible: cantReal,
        cantidad: cantReal,
        area_proceso: muebleAEditar.area_proceso || muebleAEditar.area || 'General',
        responsable: muebleAEditar.responsable || muebleAEditar.custodio || '',
        estado_operativo: muebleAEditar.estado_operativo || (muebleAEditar.estado === 'En Uso' || muebleAEditar.estado === 'Mantenimiento' ? muebleAEditar.estado : 'Disponible'),
        fecha_adquisicion: muebleAEditar.fecha_adquisicion ? String(muebleAEditar.fecha_adquisicion).split('T')[0] : new Date().toISOString().split('T')[0],
        proveedor: muebleAEditar.proveedor_origen || muebleAEditar.proveedor || muebleAEditar.origen || '',
        observaciones: muebleAEditar.observaciones || muebleAEditar.descripcion || muebleAEditar.notas || '',
        en_contabilidad: Boolean(muebleAEditar.en_contabilidad),
      });
      return;
    }

    // Si es creación, buscar consecutivo oficial desde BD (sin caché)
    let isMounted = true;
    const fetchSiguientePlaca = async () => {
      setLoadingPlaca(true);
      try {
        const res = await inventoryApi.getSiguientePlacaMobiliario();
        const placaDb = String(res?.placa || res?.code || '').trim();
        if (isMounted && placaDb && !userEditedCodeRef.current) {
          suggestedCodeRef.current = placaDb;
          setFormData((prev) => ({
            ...prev,
            codigo: placaDb,
            placa: placaDb,
          }));
        }
      } catch (err) {
        console.warn('Fallo consulta automática de consecutivo:', err);
      } finally {
        if (isMounted) setLoadingPlaca(false);
      }
    };

    fetchSiguientePlaca();

    return () => {
      isMounted = false;
    };
  }, [isOpen, muebleAEditar]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    if (name === 'codigo' || name === 'placa') {
      userEditedCodeRef.current = value.trim().toLowerCase() !== String(suggestedCodeRef.current || '').trim().toLowerCase();
      setCodeCollision(null);
    }
    setFormData((prev) => {
      const val = type === 'number' ? (value === '' ? '' : Math.max(1, Math.min(9999, Number(value)))) : value;
      const updated = { ...prev, [name]: val };
      if (name === 'disponible') updated.cantidad = val;
      if (name === 'cantidad') updated.disponible = val;
      if (name === 'codigo') updated.placa = val;
      if (name === 'placa') updated.codigo = val;
      return updated;
    });
  };

  const handleCodeCollision = async ({ existingCode, nextAvailableCode = '' }) => {
    const cleanExisting = String(existingCode || '').trim();
    let resolvedNext = String(nextAvailableCode || '').trim();
    if (!resolvedNext) {
      try {
        const parsed = extractCodePrefixAndPadding(
          cleanExisting,
          MODULE_CODE_DEFAULTS.mobiliario.prefix,
          MODULE_CODE_DEFAULTS.mobiliario.minPadding
        );
        resolvedNext = await inventoryApi.getNextAvailableCode('mobiliario', 'placa', parsed.prefix, {
          minPadding: Math.max(MODULE_CODE_DEFAULTS.mobiliario.minPadding, parsed.padding),
          existingCode: cleanExisting,
        });
      } catch (_) {}
    }

    const resolution = buildCollisionResolution({
      existingCode: cleanExisting,
      nextAvailableCode: resolvedNext,
      suggestedCode: suggestedCodeRef.current,
      userEdited: userEditedCodeRef.current,
    });

    if (resolution.shouldAutoApply && resolution.nextAvailableCode) {
      suggestedCodeRef.current = resolution.nextAvailableCode;
      userEditedCodeRef.current = false;
      setFormData((prev) => ({
        ...prev,
        codigo: resolution.nextAvailableCode,
        placa: resolution.nextAvailableCode,
      }));
    }

    setCodeCollision(resolution);
    showInfo(resolution.toastTitle, resolution.toastMessage, {
      type: 'warning',
      iconType: 'alert',
      duration: 8000,
    });

    if (typeof onCollisionRefresh === 'function') {
      Promise.resolve(onCollisionRefresh()).catch(() => {});
    }
  };

  const handleValidarPaso1 = () => {
    if (!formData.nombre?.trim()) {
      showError('Validación', 'El nombre del mueble es obligatorio.');
      return false;
    }
    const codigoActual = formData.codigo || formData.placa;
    if (!codigoActual?.trim()) {
      showError('Validación', 'El Código o Placa del mobiliario es obligatorio.');
      return false;
    }
    if (!formData.categoria) {
      showError('Validación', 'La Categoría es obligatoria.');
      return false;
    }
    if (!(formData.sede || '').trim()) {
      showError('Validación', 'La sede institucional es obligatoria.');
      return false;
    }
    return true;
  };

  const handleSiguiente = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (paso === 1) {
      if (!handleValidarPaso1()) return;
      setPaso(2);
    } else if (paso === 2) {
      setPaso(3);
    }
  };

  const handleAnterior = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setPaso((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (paso < 3) {
      handleSiguiente(e);
      return;
    }

    if (!handleValidarPaso1()) {
      setPaso(1);
      return;
    }

    setSubmitting(true);
    setCodeCollision(null);
    const placaFinal = (formData.codigo || formData.placa || '').trim().toUpperCase();
    let imagenPreparada = null;
    let guardado = false;
    try {
      // Foto principal: se sube ahora (al Guardar), nunca antes
      imagenPreparada = await prepararImagenParaGuardar(imagen, { modulo: MODULO_IMAGEN.mobiliario, codigo: placaFinal });

      const cantFinal = Math.max(1, parseInt(formData.disponible ?? formData.cantidad, 10) || 1);

      const payload = pickMobiliarioPayload({
        placa: placaFinal,
        nombre: formData.nombre.trim(),
        categoria: formData.categoria || 'Mobiliario',
        sede: formData.sede,
        ubicacion_especifica: normalizeUbicacionEstante(formData.ubicacion || '') || 'Área General',
        material: formData.material,
        color: formData.color.trim(),
        dimensiones: formData.dimensiones.trim(),
        estado_conservacion: formData.condicion_fisica,
        cantidad: cantFinal,
        fecha_adquisicion: formData.fecha_adquisicion || null,
        proveedor_origen: formData.proveedor.trim(),
        observaciones: formData.observaciones.trim(),
        descripcion: formData.observaciones.trim(),
        en_contabilidad: Boolean(formData.en_contabilidad),
        ...(imagenPreparada.cambio ? { imagen_url: imagenPreparada.imagenUrl } : {}),
      }, !isEditing);

      if (isEditing) {
        // === MODO EDICIÓN (UPDATE estrictamente whitelisted) ===
        const updatedResult = await inventoryApi.updateMobiliario(muebleAEditar.id || placaFinal, payload, muebleAEditar);
        guardado = true;
        const finalItem = updatedResult || { ...muebleAEditar, ...payload, id: muebleAEditar.id || placaFinal, placa: placaFinal };

        if (onMobiliarioSaved) {
          onMobiliarioSaved(finalItem);
        } else if (onMobiliarioCreated) {
          onMobiliarioCreated(finalItem);
        }

        showEditSuccess({
          nombre: formData.nombre,
          codigo: placaFinal,
          tipo: 'Mobiliario',
        });

        onClose();
        return;
      }

      // === MODO CREACIÓN (INSERT estrictamente whitelisted) ===
      const result = await inventoryApi.createMobiliario(payload);
      guardado = true;

      if (onMobiliarioSaved) {
        onMobiliarioSaved(result || payload);
      } else if (onMobiliarioCreated) {
        onMobiliarioCreated(result || payload);
      }

      showNewItemSuccess({
        nombre: formData.nombre,
        codigo: payload.placa,
        sedeOUbicacion: `${formData.sede}${formData.ubicacion ? ` (${formData.ubicacion})` : ''}`,
      });

      onClose();
    } catch (err) {
      if (!guardado) descartarImagenSubida(imagenPreparada);
      console.error('Error al procesar mobiliario:', err);
      if (!isEditing && isDuplicateCodeError(err)) {
        const info = extractDuplicateCodeInfo(err);
        await handleCodeCollision({
          existingCode: info?.existingCode || placaFinal,
          nextAvailableCode: info?.nextAvailableCode || '',
        });
      } else {
        showError(isEditing ? 'Error al Actualizar' : 'Error al Registrar', err.message || 'No fue posible guardar los cambios del mobiliario.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const codigoHeader = formData.codigo || formData.placa || (muebleAEditar && (muebleAEditar.codigo || muebleAEditar.placa || muebleAEditar.id_referencia || muebleAEditar.id)) || 'MOB-001';

  const activeArea = formData.area_proceso || 'default';
  const currentTheme = getProgramTheme(activeArea, 'default');
  const headerTheme = getProgramHeaderTheme(activeArea, 'default');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      onClick={() => !submitting && onClose()}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-white dark:bg-[#0b1320] border rounded-2xl shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--surface, #0b1320)',
          border: `1.5px solid ${currentTheme.cardBorder || currentTheme.accentBorder}`,
          borderRadius: '16px',
          maxWidth: '56rem',
          width: '100%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
          boxSizing: 'border-box',
          position: 'relative',
          overflow: 'hidden',
          transition: 'border-color 0.3s ease',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Fijo con Tematización Dinámica FMO */}
        <div
          className="visorth-modal-header"
          style={{
            background: headerTheme.gradient,
            color: headerTheme.textColor,
            borderBottom: `2px solid ${headerTheme.iconBorder}`,
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            transition: 'background 0.3s ease, color 0.3s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {headerTheme.circleSrc && (
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  backgroundColor: headerTheme.iconBg,
                  border: `1px solid ${headerTheme.iconBorder}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all 0.3s ease',
                }}
              >
                <img
                  src={headerTheme.circleSrc}
                  alt={headerTheme.name}
                  style={{ width: '26px', height: '26px', objectFit: 'contain' }}
                />
              </div>
            )}
            <div>
              <span
                style={{
                  fontFamily: 'var(--mono)',
                  color: headerTheme.subtextColor,
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'block',
                  marginBottom: '2px',
                  transition: 'color 0.3s ease',
                }}
              >
                {codigoHeader}
              </span>
              <h3 className="text-sm sm:text-base font-bold m-0" style={{ margin: 0, fontSize: '15px', color: headerTheme.textColor, transition: 'color 0.3s ease' }}>
                {isEditing ? 'Editar Mobiliario' : 'Nuevo Mobiliario'}
              </h3>
              <p className="text-[11px] sm:text-xs m-0" style={{ margin: '2px 0 0 0', fontSize: '12px', color: headerTheme.subtextColor, transition: 'color 0.3s ease' }}>
                {isEditing
                  ? 'Modifica los datos del mobiliario y sus especificaciones físicas'
                  : 'Mesas, sillería, estantes y enseres para espacios formativos'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            style={{
              padding: '8px',
              borderRadius: '10px',
              background: 'transparent',
              color: headerTheme.textColor,
              cursor: 'pointer',
              border: 'none',
              outline: 'none',
              transition: 'all 0.15s ease',
              opacity: 0.85,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.backgroundColor = headerTheme.closeHoverBg; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.85'; e.currentTarget.style.backgroundColor = 'transparent'; }}
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Fijo bajo el Header: Pastillas Redondeadas */}
        <div
          className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f172a]/50 shrink-0"
          style={{
            padding: '10px 20px',
            borderBottom: '1px solid var(--line, #1e293b)',
            backgroundColor: 'var(--surface-2, rgba(15, 23, 42, 0.6))',
            flexShrink: 0,
          }}
        >
          <div
            className="flex items-center justify-between gap-2 max-w-4xl mx-auto"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              width: '100%',
            }}
          >
            {[
              { paso: 1, label: 'Identificación', icono: '1' },
              { paso: 2, label: 'Ficha Técnica', icono: '2' },
              { paso: 3, label: 'Asignación / Estado', icono: '3' },
            ].map((item) => {
              const isActive = paso === item.paso;
              const isDone = paso > item.paso;
              return (
                <button
                  key={item.paso}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (item.paso === 1 || handleValidarPaso1()) {
                      setPaso(item.paso);
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${isActive
                    ? 'bg-[#abd037] hover:bg-[#96bc28] text-[#013a52] border-[#abd037] shadow-sm'
                    : isDone
                      ? 'bg-lime-500/10 text-[#013a52] dark:text-[#abd037] border-lime-500/30 hover:bg-lime-500/20'
                      : 'bg-slate-100 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700/60 hover:bg-slate-200 dark:hover:bg-slate-800'
                    }`}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    backgroundColor: isActive
                      ? '#abd037'
                      : isDone
                        ? 'rgba(171, 208, 55, 0.12)'
                        : 'rgba(30, 41, 59, 0.4)',
                    color: isActive
                      ? '#013a52'
                      : isDone
                        ? 'var(--text-h, #013a52)'
                        : 'var(--text-dim, #94a3b8)',
                    border: isActive
                      ? '1px solid #abd037'
                      : isDone
                        ? '1px solid rgba(171, 208, 55, 0.35)'
                        : '1px solid var(--line, #334155)',
                    boxShadow: isActive ? '0 2px 10px rgba(171, 208, 55, 0.35)' : 'none',
                  }}
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${isActive
                      ? 'bg-[#013a52] text-white font-extrabold'
                      : isDone
                        ? 'bg-[#abd037] text-[#013a52] font-bold'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold'
                      }`}
                    style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px',
                      backgroundColor: isActive
                        ? '#013a52'
                        : isDone
                          ? '#abd037'
                          : 'rgba(148, 163, 184, 0.2)',
                      color: isActive
                        ? '#ffffff'
                        : isDone
                          ? '#013a52'
                          : 'var(--text-dim, #94a3b8)',
                    }}
                  >
                    {isDone ? '✓' : item.icono}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Formulario Estructurado con Flex y Scroll interno */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 overflow-hidden"
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
        >
          {/* Cuerpo del Formulario con scroll vertical */}
          <div
            className="p-4 sm:p-5 text-sm overflow-y-auto flex-1"
            style={{
              padding: '16px 20px',
              backgroundColor: 'var(--surface, #0b1320)',
              overflowY: 'auto',
              flex: 1,
              minHeight: 0,
            }}
          >
            {!isEditing && codeCollision && (
              <CodeCollisionBanner
                collision={codeCollision}
                currentStep={paso}
                onApplySuggested={(nextCode) => {
                  suggestedCodeRef.current = nextCode;
                  userEditedCodeRef.current = false;
                  setFormData((prev) => ({ ...prev, codigo: nextCode, placa: nextCode }));
                  setCodeCollision(null);
                }}
                onGoToStep1={() => setPaso(1)}
                onDismiss={() => setCodeCollision(null)}
              />
            )}
            {/* PESTAÑA 1: IDENTIFICACIÓN Y CLASIFICACIÓN */}
            {paso === 1 && (
              <div className="animate-fade-in">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #1e293b)', paddingBottom: '6px', marginBottom: '14px' }}>
                  <h4
                    className="font-bold text-xs uppercase tracking-wider m-0 text-[#013a52] dark:text-[#abd037]"
                    style={{ color: 'var(--text-h, #013a52)', margin: 0, fontSize: '12px', fontWeight: 700 }}
                  >
                    Identificación y Clasificación
                  </h4>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">* Campos obligatorios</span>
                </div>

                {/* Fila 1: Nombre del Elemento / Mueble (Izquierda) + Código / Placa (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Nombre del mueble *
                    </label>
                    <input
                      required
                      type="text"
                      name="nombre"
                      maxLength={90}
                      value={formData.nombre}
                      onChange={handleChange}
                      placeholder="Ej. Mesa de Trabajo Robótica STEAM"
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold">
                        Código / Placa *
                      </label>
                      <span className="text-[10px] text-[#013a52] dark:text-[#abd037] font-semibold" style={{ color: 'var(--text-h, #013a52)' }}>
                        Formato MOB-XXX
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        required
                        type="text"
                        name="codigo"
                        maxLength={25}
                        value={formData.codigo}
                        onChange={handleChange}
                        placeholder="Ej: MOB-001"
                        disabled={isEditing}
                        className={`w-full font-sans tracking-wide rounded-lg px-3 py-1.5 text-sm border focus:outline-none transition-colors ${isEditing
                          ? 'opacity-80 cursor-not-allowed text-slate-400'
                          : 'focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037]'
                          }`}
                        style={{
                          backgroundColor: 'var(--bg, #0f172a)',
                          color: isEditing ? 'var(--text-dim, #94a3b8)' : 'var(--text, #f8fafc)',
                          borderColor: 'var(--line, #334155)',
                        }}
                      />
                      {loadingPlaca && (
                        <div className="absolute right-3 top-2 flex items-center gap-1 text-[11px] text-[#013a52] dark:text-[#abd037]">
                          <Loader2 size={12} className="animate-spin" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Fila 2: Categoría (Izquierda) + Cantidad / Stock (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Categoría *
                    </label>
                    <select
                      name="categoria"
                      value={formData.categoria}
                      onChange={handleChange}
                      required
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      {CATEGORIAS_MOBILIARIO.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Cantidad (unidades) *
                    </label>
                    <input
                      required
                      type="number"
                      name="disponible"
                      min={1}
                      max={9999}
                      value={formData.disponible}
                      onChange={handleChange}
                      className="w-full font-sans tracking-wide bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>
                </div>

                {/* Fila 3: Condición Física (Izquierda) + Área Asignada / Programa FMO con Badge en tabla (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Condición física
                    </label>
                    <select
                      name="condicion_fisica"
                      value={formData.condicion_fisica}
                      onChange={handleChange}
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      {CONDICIONES_FISICAS.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <ProgramAreaSelect
                      label="Área asignada / programa FMO"
                      value={formData.area_proceso || 'General'}
                      defaultProgram="teachlabs"
                      showPreview={false}
                      onChange={(e) => setFormData({ ...formData, area_proceso: e.target.value })}
                    />
                    <div
                      className="h-[36px] px-3 py-1 bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg flex items-center justify-between"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Distintivo en tabla:</span>
                      <ProgramAreaBadge
                        area={formData.area_proceso || 'General'}
                        defaultProgram="teachlabs"
                        iconSize={16}
                      />
                    </div>
                  </div>
                </div>

                {/* Fila 4: Sede Institucional (Izquierda) + Espacio / Área Específica (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Sede institucional *
                    </label>
                    <select
                      name="sede"
                      value={formData.sede || ''}
                      onChange={handleChange}
                      required
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-input, #ffffff)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      <option value="">Seleccione una sede...</option>
                      {sedesOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Contenedor / Espacio específico
                    </label>
                    <ContenedorEstanteSelect
                      value={formData.ubicacion}
                      contenedores={contenedores}
                      onOpenGestionContenedores={onOpenGestionContenedores}
                      onChange={(nextVal) =>
                        setFormData((prev) => ({
                          ...prev,
                          ubicacion: nextVal,
                        }))
                      }
                      placeholder="Ej. D3-4.3 o Sala Robótica, Bodega..."
                      emptyLabel="Área General"
                    />
                  </div>
                </div>

                {/* Foto principal del ítem (se sube solo al Guardar) */}
                <div style={{ marginTop: '14px' }}>
                  <ItemImageField
                    value={imagen}
                    onChange={setImagen}
                    disabled={submitting}
                    itemName={formData.nombre}
                  />
                </div>
              </div>
            )}

            {/* PESTAÑA 2: ESPECIFICACIONES FÍSICAS */}
            {paso === 2 && (
              <div className="animate-fade-in">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #1e293b)', paddingBottom: '6px', marginBottom: '14px' }}>
                  <h4
                    className="font-bold text-xs uppercase tracking-wider m-0 text-[#013a52] dark:text-[#abd037]"
                    style={{ color: 'var(--text-h, #013a52)', margin: 0, fontSize: '12px', fontWeight: 700 }}
                  >
                    Especificaciones Físicas y Dimensiones
                  </h4>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">* Campos obligatorios</span>
                </div>

                {/* Fila 1: Material (Izquierda) + Color (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Material de fabricación
                    </label>
                    <select
                      name="material"
                      value={formData.material}
                      onChange={handleChange}
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      {MATERIALES_OPCIONES.map((mat) => (
                        <option key={mat} value={mat}>
                          {mat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Color
                    </label>
                    <input
                      type="text"
                      name="color"
                      maxLength={40}
                      value={formData.color}
                      onChange={handleChange}
                      placeholder="Ej. Blanco / Gris / Madera clara"
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>
                </div>

                {/* Fila 2: Dimensiones */}
                <div style={{ marginBottom: '12px' }}>
                  <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                    Dimensiones (alto × ancho × fondo)
                  </label>
                  <input
                    type="text"
                    name="dimensiones"
                    maxLength={50}
                    value={formData.dimensiones}
                    onChange={handleChange}
                    placeholder="Ej. 75cm x 160cm x 80cm"
                    className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                    style={{
                      backgroundColor: 'var(--bg, #0f172a)',
                      color: 'var(--text, #f8fafc)',
                      borderColor: 'var(--line, #334155)',
                    }}
                  />
                </div>
              </div>
            )}

            {/* PESTAÑA 3: ASIGNACIÓN, ESTADO Y ADQUISICIÓN */}
            {paso === 3 && (
              <div className="animate-fade-in">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #1e293b)', paddingBottom: '6px', marginBottom: '14px' }}>
                  <h4
                    className="font-bold text-xs uppercase tracking-wider m-0 text-[#013a52] dark:text-[#abd037]"
                    style={{ color: 'var(--text-h, #013a52)', margin: 0, fontSize: '12px', fontWeight: 700 }}
                  >
                    Asignación, Estado y Observaciones
                  </h4>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">* Campos obligatorios</span>
                </div>

                {/* Fila 1: Responsable / Asignado (Izquierda) + Estado Operativo (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Responsable o custodio asignado
                    </label>
                    <input
                      type="text"
                      name="responsable"
                      maxLength={80}
                      value={formData.responsable}
                      onChange={handleChange}
                      placeholder="Ej. Bodega Central o Custodio"
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Estado operativo
                    </label>
                    <select
                      name="estado_operativo"
                      value={formData.estado_operativo}
                      onChange={handleChange}
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    >
                      {ESTADOS_OPERATIVOS.map((eo) => (
                        <option key={eo} value={eo}>
                          {eo}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Fila 2: Fecha Adquisición (Izquierda) + Proveedor / Donante (Derecha) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '12px' }}>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Fecha de adquisición o registro
                    </label>
                    <input
                      type="date"
                      name="fecha_adquisicion"
                      value={formData.fecha_adquisicion}
                      onChange={handleChange}
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                      Proveedor, fabricante o donante
                    </label>
                    <input
                      type="text"
                      name="proveedor"
                      maxLength={90}
                      value={formData.proveedor}
                      onChange={handleChange}
                      placeholder="Ej. Muebles & Diseños SAS o Donación Institucional"
                      className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors"
                      style={{
                        backgroundColor: 'var(--bg, #0f172a)',
                        color: 'var(--text, #f8fafc)',
                        borderColor: 'var(--line, #334155)',
                      }}
                    />
                  </div>
                </div>

                {/* Fila 3: Observaciones Físicas o Notas */}
                <div style={{ marginBottom: '12px' }}>
                  <label className="block text-slate-700 dark:text-slate-300 text-xs font-semibold mb-1">
                    Observaciones físicas o notas
                  </label>
                  <textarea
                    rows={2}
                    name="observaciones"
                    maxLength={350}
                    value={formData.observaciones}
                    onChange={handleChange}
                    placeholder="Detalles físicos específicos: ruedas con freno de seguridad, llave incluida, etc."
                    className="w-full bg-slate-50 dark:bg-[#0f172a] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#abd037]/50 focus:border-[#abd037] transition-colors resize-none"
                    style={{
                      backgroundColor: 'var(--bg, #0f172a)',
                      color: 'var(--text, #f8fafc)',
                      borderColor: 'var(--line, #334155)',
                    }}
                  />
                </div>

                {/* Control de Seguimiento Contable Institucional */}
                <div style={{ marginBottom: '12px' }}>
                  <label
                    className="relative flex items-center justify-between gap-3 p-3.5 rounded-xl cursor-pointer transition-all duration-200 select-none border group"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '12px 16px',
                      borderRadius: '12px',
                      cursor: 'pointer',
                      userSelect: 'none',
                      transition: 'all 0.2s ease',
                      backgroundColor: formData.en_contabilidad
                        ? 'rgba(171, 208, 55, 0.12)'
                        : 'var(--surface-2, #f8fafc)',
                      borderColor: formData.en_contabilidad
                        ? '#abd037'
                        : 'var(--line, #cbd5e1)',
                      boxShadow: formData.en_contabilidad
                        ? '0 0 0 1px rgba(171, 208, 55, 0.35), 0 2px 8px -1px rgba(171, 208, 55, 0.2)'
                        : 'none',
                    }}
                  >
                    <input
                      type="checkbox"
                      name="en_contabilidad"
                      checked={Boolean(formData.en_contabilidad)}
                      onChange={(e) => setFormData({ ...formData, en_contabilidad: e.target.checked })}
                      style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 0, height: 0 }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                      {/* Icono temático de Contabilidad / FMO */}
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '10px',
                          backgroundColor: formData.en_contabilidad
                            ? 'rgba(171, 208, 55, 0.22)'
                            : 'rgba(148, 163, 184, 0.15)',
                          border: formData.en_contabilidad
                            ? '1px solid rgba(171, 208, 55, 0.45)'
                            : '1px solid var(--line, #e2e8f0)',
                          color: formData.en_contabilidad ? '#013a52' : 'var(--text-dim, #64748b)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '18px',
                          flexShrink: 0,
                          transition: 'all 0.2s ease',
                        }}
                      >
                        🏛️
                      </div>

                      {/* Textos estructurados con jerarquía estricta (sin colapso) */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: 'var(--text-h, #0f172a)',
                              lineHeight: 1.2,
                            }}
                          >
                            Registrado en Contabilidad
                          </span>
                          {formData.en_contabilidad ? (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '1.5px 7px',
                                borderRadius: '9999px',
                                backgroundColor: '#abd037',
                                color: '#013a52',
                                textTransform: 'uppercase',
                                letterSpacing: '0.04em',
                              }}
                            >
                              Activo
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 600,
                                padding: '1.5px 7px',
                                borderRadius: '9999px',
                                backgroundColor: 'rgba(148, 163, 184, 0.2)',
                                color: 'var(--text-dim, #64748b)',
                                textTransform: 'uppercase',
                                letterSpacing: '0.04em',
                              }}
                            >
                              Pendiente
                            </span>
                          )}
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: '11.5px',
                            color: 'var(--text-dim, #64748b)',
                            lineHeight: 1.35,
                          }}
                        >
                          Marcar si este bien ya cuenta con registro y soporte en el área contable
                        </p>
                      </div>
                    </div>

                    {/* Switch Toggle Animado Verde */}
                    <div
                      aria-hidden="true"
                      style={{
                        width: '44px',
                        height: '24px',
                        borderRadius: '9999px',
                        backgroundColor: formData.en_contabilidad ? '#abd037' : '#cbd5e1',
                        position: 'relative',
                        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                        flexShrink: 0,
                        boxShadow: formData.en_contabilidad
                          ? '0 0 10px rgba(171, 208, 55, 0.4)'
                          : 'inset 0 1px 2px rgba(0, 0, 0, 0.1)',
                      }}
                    >
                      <div
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          position: 'absolute',
                          top: '3px',
                          left: formData.en_contabilidad ? '23px' : '3px',
                          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {formData.en_contabilidad && (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#013a52" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Footer Fijo Abajo */}
          <div
            className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f172a] flex items-center justify-between shrink-0"
            style={{
              backgroundColor: 'var(--surface-2, #0f172a)',
              borderTop: '1px solid var(--line, #1e293b)',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexShrink: 0,
            }}
          >
            {/* Botón Cancelar (Izquierda) */}
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                backgroundColor: 'transparent',
                border: '1px solid var(--line, #334155)',
                color: 'var(--text-dim, #94a3b8)',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              Cancelar
            </button>

            {/* Botones de Navegación del Asistente (Derecha) */}
            <div
              className="flex items-center gap-2.5"
              style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
            >
              {paso > 1 && (
                <button
                  key="btn-prev-step"
                  type="button"
                  disabled={submitting}
                  onClick={handleAnterior}
                  className="cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold transition-all"
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--surface, #1e293b)',
                    border: '1px solid var(--line, #334155)',
                    color: 'var(--text, #f8fafc)',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  ← Anterior
                </button>
              )}

              {paso < 3 ? (
                <button
                  key="btn-next-step"
                  type="button"
                  onClick={handleSiguiente}
                  className="px-5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md bg-[#abd037] hover:bg-[#96bc28] text-[#013a52]"
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    backgroundColor: '#abd037',
                    border: 'none',
                    color: '#013a52',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 14px rgba(171, 208, 55, 0.35)',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#96bc28'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#abd037'; }}
                >
                  <span>Siguiente</span>
                  <span>→</span>
                </button>
              ) : (
                <button
                  key="btn-submit-form"
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md bg-[#abd037] hover:bg-[#96bc28] text-[#013a52]"
                  style={{
                    padding: '8px 20px',
                    borderRadius: '8px',
                    backgroundColor: btnHover ? '#96bc28' : '#abd037',
                    border: 'none',
                    color: '#013a52',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(171, 208, 55, 0.35)',
                    transition: 'all 0.3s ease',
                    opacity: submitting ? 0.7 : 1,
                  }}
                  onMouseEnter={() => {
                    if (!submitting) setBtnHover(true);
                  }}
                  onMouseLeave={() => {
                    if (!submitting) setBtnHover(false);
                  }}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" style={{ color: '#013a52' }} />
                      <span>{isEditing ? 'Guardando...' : 'Registrar Mobiliario'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isEditing ? 'Guardar Cambios' : 'Registrar Mobiliario'}</span>
                      <span>→</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
