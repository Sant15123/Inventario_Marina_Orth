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
  Cpu,
  Loader2,
  CheckCircle,
  Tag,
  MapPin,
  Calendar,
  Layers,
  Wrench,
  DollarSign,
} from 'lucide-react';
import { inventoryApi, pickElectronicaPayload, isDuplicateCodeError, extractDuplicateCodeInfo } from '../../services/inventoryApi';
import { MODULE_CODE_DEFAULTS, extractCodePrefixAndPadding } from '../../utils/codeSequenceUtils';
import CodeCollisionBanner, { buildCollisionResolution } from '../common/CodeCollisionBanner';
import { useToast } from '../../context/ToastContext';
import ProgramAreaBadge, { ProgramAreaSelect } from '../common/ProgramAreaBadge';
import { getProgramHeaderTheme, getProgramTheme } from '../../utils/programThemes';
import ContenedorEstanteSelect from '../common/ContenedorEstanteSelect';
import { normalizeUbicacionEstante } from '../../utils/ubicacionEstante';

const SUBCATEGORIAS_ELECTRONICA = [
  'Instrumentación',
  'Placas de Desarrollo',
  'Herramienta Electrónica',
  'Kits Programables / STEAM',
  'Fuentes & Osciloscopios',
  'Sensores Especiales Reutilizables',
  'Otro Equipo Electrónico',
];

const CONDICIONES_ELECTRONICA = [
  'Excelente / Nuevo',
  'Bueno',
  'Regular',
  'Requiere Reparación',
];

const ESTADOS_OPERATIVOS = [
  'Disponible',
  'En Préstamo',
  'En Mantenimiento',
  'Baja',
];

const SEDES_DEFAULT = ['Medellín', 'Carmen de Viboral', 'La Ceja', 'El Retiro', 'Santuario'];

export default function ModalRegistroElectronica({
  isOpen,
  onClose,
  onEquipoCreated,
  onEquipoSaved,
  equipoAEditar = null,
  sedes = SEDES_DEFAULT,
  onCollisionRefresh,
  contenedores = [],
  onOpenGestionContenedores,
}) {
  const { showNewItemSuccess, showEditSuccess, showError, showInfo } = useToast();
  const isEditing = Boolean(equipoAEditar);

  const [submitting, setSubmitting] = useState(false);
  const [loadingPlaca, setLoadingPlaca] = useState(false);
  const [btnHover, setBtnHover] = useState(false);
  const [pasoActual, setPasoActual] = useState(1);
  const [codeCollision, setCodeCollision] = useState(null);
  const [imagen, setImagen] = useState(() => crearEstadoImagen());
  const suggestedCodeRef = useRef('');
  const userEditedCodeRef = useRef(false);

  const initialForm = {
    id: '',
    placa: '',
    nombre: '',
    subcategoria: 'Instrumentación',
    marca: '',
    modelo: '',
    serial: '',
    cantidad: 1,
    condicion: 'Bueno',
    responsable: '',
    estado: 'Disponible',
    area_asignada: 'Robótica',
    sede: resolveNormalizedSede(sedes[0] || 'Medellín', sedes, 'Medellín'),
    ubicacion: 'Laboratorio de Robótica',
    fecha_adquisicion: new Date().toISOString().split('T')[0],
    valor_estimado: '',
    observaciones: '',
  };

  const [formData, setFormData] = useState(initialForm);
  const sedesOptions = useMemo(() => buildSedeOptions(sedes, formData.sede), [sedes, formData.sede]);

  // Sincronizar formulario al abrir o cambiar de modo
  useEffect(() => {
    if (!isOpen) {
      setFormData(initialForm);
      setPasoActual(1);
      setCodeCollision(null);
      setImagen(crearEstadoImagen());
      suggestedCodeRef.current = '';
      userEditedCodeRef.current = false;
      return;
    }

    setPasoActual(1);
    setCodeCollision(null);
    setImagen(crearEstadoImagen(equipoAEditar?.imagen_url));
    userEditedCodeRef.current = false;

    if (equipoAEditar) {
      const placaReal = equipoAEditar.placa || equipoAEditar.codigo || equipoAEditar.id || '';
      setFormData({
        id: equipoAEditar.id || '',
        placa: placaReal,
        nombre: equipoAEditar.nombre || equipoAEditar.material || equipoAEditar.name || '',
        subcategoria: equipoAEditar.subcategoria || equipoAEditar.categoria || 'Instrumentación',
        marca: equipoAEditar.marca || '',
        modelo: equipoAEditar.modelo || '',
        serial: equipoAEditar.serial || '',
        cantidad: Number(equipoAEditar.cantidad ?? 1),
        condicion: equipoAEditar.condicion || equipoAEditar.condicion_fisica || 'Bueno',
        responsable: equipoAEditar.responsable || equipoAEditar.custodio || '',
        estado: equipoAEditar.estado || 'Disponible',
        area_asignada: equipoAEditar.area_asignada || equipoAEditar.area || 'Robótica',
        sede: resolveNormalizedSede(equipoAEditar, sedes, sedes[0] || 'Medellín'),
        ubicacion: normalizeUbicacionEstante(equipoAEditar.ubicacion || 'Laboratorio de Robótica'),
        fecha_adquisicion: equipoAEditar.fecha_adquisicion
          ? String(equipoAEditar.fecha_adquisicion).split('T')[0]
          : new Date().toISOString().split('T')[0],
        valor_estimado: equipoAEditar.valor_estimado !== undefined && equipoAEditar.valor_estimado !== null
          ? String(equipoAEditar.valor_estimado)
          : '',
        observaciones: equipoAEditar.observaciones || equipoAEditar.descripcion || equipoAEditar.notas || '',
      });
      return;
    }

    // Modo creación: consultar consecutivo oficial ELE-FMO-XXX desde BD (sin caché)
    let isMounted = true;
    const fetchSiguientePlaca = async () => {
      setLoadingPlaca(true);
      try {
        const res = await inventoryApi.getSiguientePlacaElectronica();
        const placaDb = String(res?.placa || res?.code || '').trim();
        if (isMounted && placaDb && !userEditedCodeRef.current) {
          suggestedCodeRef.current = placaDb;
          setFormData((prev) => ({
            ...prev,
            placa: placaDb,
          }));
        }
      } catch (err) {
        console.warn('Fallo consulta automática de consecutivo electrónica:', err);
      } finally {
        if (isMounted) setLoadingPlaca(false);
      }
    };

    fetchSiguientePlaca();

    return () => {
      isMounted = false;
    };
  }, [isOpen, equipoAEditar]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    if (name === 'placa') {
      userEditedCodeRef.current = value.trim().toLowerCase() !== String(suggestedCodeRef.current || '').trim().toLowerCase();
      setCodeCollision(null);
    }
    setFormData((prev) => {
      const val = type === 'number'
        ? (value === '' ? '' : Math.max(0, Number(value)))
        : value;
      return { ...prev, [name]: val };
    });
  };

  const handleCodeCollision = async ({ existingCode, nextAvailableCode = '' }) => {
    const cleanExisting = String(existingCode || '').trim();
    let resolvedNext = String(nextAvailableCode || '').trim();
    if (!resolvedNext) {
      try {
        const parsed = extractCodePrefixAndPadding(
          cleanExisting,
          MODULE_CODE_DEFAULTS.equipos_electronica.prefix,
          MODULE_CODE_DEFAULTS.equipos_electronica.minPadding
        );
        resolvedNext = await inventoryApi.getNextAvailableCode('equipos_electronica', 'placa', parsed.prefix, {
          minPadding: Math.max(MODULE_CODE_DEFAULTS.equipos_electronica.minPadding, parsed.padding),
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

  const validarPaso = (paso) => {
    if (paso === 1) {
      const nombreLimpio = (formData.nombre || '').trim();
      const placaLimpia = (formData.placa || '').trim().toUpperCase();
      if (!nombreLimpio) {
        showError('Validación', 'El nombre del equipo de electrónica es obligatorio.');
        return false;
      }
      if (!placaLimpia) {
        showError('Validación', 'La placa o código consecutivo es obligatorio.');
        return false;
      }
      if (!formData.cantidad || Number(formData.cantidad) < 1) {
        showError('Validación', 'La cantidad debe ser mayor o igual a 1.');
        return false;
      }
      return true;
    }
    if (paso === 2) {
      if (!(formData.sede || '').trim()) {
        showError('Validación', 'La sede institucional es obligatoria.');
        return false;
      }
      if (!formData.estado) {
        showError('Validación', 'El estado operativo es obligatorio.');
        return false;
      }
      return true;
    }
    return true;
  };

  const handlePasoClick = (targetPaso, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (targetPaso === pasoActual) return;
    if (isEditing) {
      setPasoActual(targetPaso);
      return;
    }
    if (targetPaso > pasoActual) {
      if (!validarPaso(pasoActual)) return;
      if (targetPaso === 3 && pasoActual === 1) {
        if (!validarPaso(2)) return;
      }
    }
    setPasoActual(targetPaso);
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (pasoActual < 3) {
      if (validarPaso(pasoActual)) {
        setPasoActual((prev) => Math.min(3, prev + 1));
      }
      return;
    }

    const nombreLimpio = (formData.nombre || '').trim();
    const placaLimpia = (formData.placa || '').trim().toUpperCase();

    if (!nombreLimpio) {
      showError('Validación', 'El nombre del equipo de electrónica es obligatorio.');
      setPasoActual(1);
      return;
    }

    if (!placaLimpia) {
      showError('Validación', 'La placa o código consecutivo es obligatorio.');
      setPasoActual(1);
      return;
    }

    setSubmitting(true);
    setCodeCollision(null);
    let imagenPreparada = null;
    let guardado = false;
    try {
      // Foto principal: se sube ahora (al Guardar), nunca antes
      imagenPreparada = await prepararImagenParaGuardar(imagen, { modulo: MODULO_IMAGEN.electronica, codigo: placaLimpia });

      const areaAsignada = (typeof formData.area_asignada === 'string' && formData.area_asignada)
        ? formData.area_asignada
        : ((typeof formData.area === 'string' && formData.area) ? formData.area : 'Robótica');
      const payload = pickElectronicaPayload({
        placa: placaLimpia,
        nombre: nombreLimpio,
        subcategoria: formData.subcategoria,
        marca: formData.marca,
        modelo: formData.modelo,
        serial: formData.serial,
        cantidad: Math.max(1, parseInt(formData.cantidad, 10) || 1),
        condicion: formData.condicion,
        estado: formData.estado,
        area_asignada: areaAsignada,
        sede: formData.sede,
        ubicacion: normalizeUbicacionEstante(formData.ubicacion || '') || 'Laboratorio de Robótica',
        responsable: formData.responsable,
        fecha_adquisicion: formData.fecha_adquisicion,
        valor_estimado: formData.valor_estimado === '' ? 0 : Number(formData.valor_estimado),
        observaciones: formData.observaciones?.trim() || '',
        descripcion: formData.observaciones?.trim() || '',
        ...(imagenPreparada.cambio ? { imagen_url: imagenPreparada.imagenUrl } : {}),
      }, !isEditing);

      if (isEditing) {
        // Actualizar registro existente con columnas reales
        const updated = await inventoryApi.updateEquipoElectronica(placaLimpia, payload, equipoAEditar);
        guardado = true;
        if (onEquipoSaved) {
          onEquipoSaved(updated || { ...equipoAEditar, ...payload });
        }
        showEditSuccess(nombreLimpio, `Placa ${placaLimpia} actualizada exitosamente en inventario.`);
      } else {
        // Crear nuevo registro con columnas reales
        const nuevo = await inventoryApi.createEquipoElectronica(payload);
        guardado = true;
        if (onEquipoCreated) {
          onEquipoCreated(nuevo || payload);
        }
        showNewItemSuccess({
          nombre: nombreLimpio,
          codigo: placaLimpia,
          sedeOUbicacion: formData.ubicacion || formData.sede,
        });
      }

      onClose();
    } catch (err) {
      if (!guardado) descartarImagenSubida(imagenPreparada);
      console.error('Error al guardar equipo de electrónica:', err);
      if (!isEditing && isDuplicateCodeError(err)) {
        const info = extractDuplicateCodeInfo(err);
        await handleCodeCollision({
          existingCode: info?.existingCode || placaLimpia,
          nextAvailableCode: info?.nextAvailableCode || '',
        });
      } else {
        showError('Error al guardar', err.message || 'No fue posible registrar o actualizar el equipo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeArea =
    typeof formData.area_asignada === 'string'
      ? formData.area_asignada
      : (typeof formData.area === 'string' ? formData.area : 'Robótica');
  const currentTheme = getProgramTheme(activeArea, 'ROB');
  const headerTheme = getProgramHeaderTheme(activeArea, 'ROB');

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(1, 58, 82, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="modal-dialog flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '780px',
          backgroundColor: 'var(--surface-2, #ffffff)',
          borderRadius: '20px',
          boxShadow: '0 20px 40px -10px rgba(1, 58, 82, 0.35)',
          border: `1.5px solid ${currentTheme.cardBorder || currentTheme.accentBorder}`,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
          fontFamily: "'Poppins', sans-serif",
          transition: 'border-color 0.3s ease',
        }}
      >
        {/* ENCABEZADO DINÁMICO POR PROGRAMA FMO */}
        <div
          className="visorth-modal-header"
          style={{
            padding: '16px 22px',
            background: headerTheme.gradient,
            color: headerTheme.textColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `2px solid ${headerTheme.iconBorder}`,
            transition: 'background 0.3s ease, color 0.3s ease',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '11px',
                backgroundColor: headerTheme.iconBg,
                border: `1px solid ${headerTheme.iconBorder}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: headerTheme.textColor,
                flexShrink: 0,
                transition: 'all 0.3s ease',
              }}
            >
              {headerTheme.circleSrc ? (
                <img
                  src={headerTheme.circleSrc}
                  alt={headerTheme.name}
                  style={{ width: '28px', height: '28px', objectFit: 'contain' }}
                />
              ) : (
                <Cpu size={22} style={{ strokeWidth: 2.3 }} />
              )}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, letterSpacing: '0.01em', color: headerTheme.textColor, transition: 'color 0.3s ease' }}>
                {isEditing ? 'Editar Equipo de Electrónica' : 'Nuevo Equipo de Electrónica y Taller'}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: headerTheme.subtextColor, transition: 'color 0.3s ease' }}>
                Instrumentación, placas de desarrollo, herramientas y kits formativos reutilizables
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            style={{
              background: 'transparent',
              border: 'none',
              color: headerTheme.textColor,
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0.85,
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.backgroundColor = headerTheme.closeHoverBg; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.85'; e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <X size={20} />
          </button>
        </div>

        {/* STEPPER DE 3 PASOS */}
        <div
          style={{
            padding: '10px 22px',
            backgroundColor: 'var(--surface-2, #f8fafc)',
            borderBottom: '1px solid var(--line, #e2e8f0)',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              width: '100%',
            }}
          >
            {[
              { paso: 1, label: 'Datos Operativos', numero: '1' },
              { paso: 2, label: 'Especificaciones', numero: '2' },
              { paso: 3, label: 'Adquisición y Notas', numero: '3' },
            ].map((item) => {
              const isActive = pasoActual === item.paso;
              const isDone = pasoActual > item.paso;
              return (
                <button
                  key={item.paso}
                  type="button"
                  onClick={(e) => handlePasoClick(item.paso, e)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs transition-all cursor-pointer ${isActive
                    ? 'bg-[#abd037] text-[#013a52] font-bold border-[#abd037] shadow-sm'
                    : isDone
                      ? 'bg-lime-500/10 text-[#013a52] dark:text-[#abd037] border-lime-500/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    fontSize: '12px',
                    fontWeight: isActive ? 700 : 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    backgroundColor: isActive
                      ? '#abd037'
                      : isDone
                        ? 'rgba(171, 208, 55, 0.15)'
                        : 'var(--surface-3, #f1f5f9)',
                    color: isActive
                      ? '#013a52'
                      : isDone
                        ? 'var(--text-h, #013a52)'
                        : 'var(--text-dim, #475569)',
                    border: isActive
                      ? '1.5px solid #abd037'
                      : isDone
                        ? '1.5px solid rgba(171, 208, 55, 0.45)'
                        : '1.5px solid var(--line, #cbd5e1)',
                    boxShadow: isActive ? '0 2px 10px rgba(171, 208, 55, 0.35)' : 'none',
                  }}
                >
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '11px',
                      fontWeight: 700,
                      backgroundColor: isActive
                        ? '#013a52'
                        : isDone
                          ? '#abd037'
                          : 'rgba(100, 116, 139, 0.2)',
                      color: isActive
                        ? '#ffffff'
                        : isDone
                          ? '#013a52'
                          : 'currentColor',
                    }}
                  >
                    {isDone ? '✓' : item.numero}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CUERPO DEL FORMULARIO CON WIZARD EN 3 PASOS */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <div
            style={{
              padding: '18px 22px',
              overflowY: 'auto',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            {!isEditing && codeCollision && (
              <CodeCollisionBanner
                collision={codeCollision}
                currentStep={pasoActual}
                onApplySuggested={(nextCode) => {
                  suggestedCodeRef.current = nextCode;
                  userEditedCodeRef.current = false;
                  setFormData((prev) => ({ ...prev, placa: nextCode }));
                  setCodeCollision(null);
                }}
                onGoToStep1={() => setPasoActual(1)}
                onDismiss={() => setCodeCollision(null)}
              />
            )}
            {/* PASO 1: DATOS OPERATIVOS */}
            {pasoActual === 1 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #e2e8f0)', paddingBottom: '8px', marginBottom: '2px' }}>
                  <h4 style={{ margin: 0, fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-h, #013a52)' }}>
                    IDENTIFICACIÓN Y CLASIFICACIÓN
                  </h4>
                  <span style={{ fontSize: '11px', color: '#e11d48', fontWeight: 600 }}>* Campos obligatorios</span>
                </div>

                {/* FILA 1: Nombre del Equipo | Código / Placa */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Nombre del equipo de electrónica *
                    </label>
                    <input
                      type="text"
                      name="nombre"
                      required
                      placeholder="Ej. Multímetro Digital Automotriz True RMS"
                      value={formData.nombre}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                      onFocus={(e) => (e.target.style.borderColor = '#abd037')}
                      onBlur={(e) => (e.target.style.borderColor = 'var(--line, #cbd5e1)')}
                    />
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)' }}>
                        Código / Placa *
                      </label>
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          backgroundColor: '#abd037',
                          color: '#013a52',
                          padding: '1px 7px',
                          borderRadius: '9999px',
                        }}
                      >
                        Consecutivo oficial
                      </span>
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        name="placa"
                        required
                        placeholder="ELE-FMO-001"
                        value={formData.placa}
                        onChange={handleChange}
                        disabled={loadingPlaca}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: '9px',
                          border: '1.5px solid var(--line, #cbd5e1)',
                          backgroundColor: 'var(--surface, #ffffff)',
                          color: '#013a52',
                          fontSize: '13px',
                          fontFamily: "'Poppins', sans-serif",
                          fontWeight: 700,
                          letterSpacing: '0.03em',
                          outline: 'none',
                        }}
                        onFocus={(e) => (e.target.style.borderColor = '#abd037')}
                        onBlur={(e) => (e.target.style.borderColor = 'var(--line, #cbd5e1)')}
                      />
                      {loadingPlaca && (
                        <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)' }}>
                          <Loader2 size={16} className="animate-spin text-[#abd037]" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* FILA 2: Subcategoría / Tipo | Cantidad y Condición */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Subcategoría o tipo *
                    </label>
                    <select
                      name="subcategoria"
                      value={formData.subcategoria}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                      onFocus={(e) => (e.target.style.borderColor = '#abd037')}
                      onBlur={(e) => (e.target.style.borderColor = 'var(--line, #cbd5e1)')}
                    >
                      {SUBCATEGORIAS_ELECTRONICA.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                        Cantidad *
                      </label>
                      <input
                        type="number"
                        name="cantidad"
                        min="1"
                        required
                        value={formData.cantidad}
                        onChange={handleChange}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1.5px solid var(--line, #cbd5e1)',
                          backgroundColor: 'var(--surface, #ffffff)',
                          color: 'var(--text, #0f172a)',
                          fontSize: '13px',
                          fontFamily: "'Poppins', sans-serif",
                          fontWeight: 600,
                          outline: 'none',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                        Condición *
                      </label>
                      <select
                        name="condicion"
                        value={formData.condicion}
                        onChange={handleChange}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1.5px solid var(--line, #cbd5e1)',
                          backgroundColor: 'var(--surface, #ffffff)',
                          color: 'var(--text, #0f172a)',
                          fontSize: '12.5px',
                          fontFamily: "'Poppins', sans-serif",
                          fontWeight: 500,
                          outline: 'none',
                        }}
                      >
                        {CONDICIONES_ELECTRONICA.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* FILA 3: Área Asignada / Programa FMO */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)' }}>
                      Área asignada / programa FMO <span style={{ color: '#e11d48' }}>*</span>
                    </label>
                    <ProgramAreaBadge
                      area={typeof formData.area_asignada === 'string' ? formData.area_asignada : 'Robótica'}
                      size="sm"
                    />
                  </div>
                  <ProgramAreaSelect
                    label={null}
                    showPreview={false}
                    value={typeof formData.area_asignada === 'string' ? formData.area_asignada : 'Robótica'}
                    onChange={(e) => {
                      const val = typeof e === 'string' ? e : e?.target?.value || '';
                      setFormData((prev) => ({ ...prev, area_asignada: val, area: val }));
                    }}
                    required
                  />
                </div>

                {/* FILA 4: Foto principal del ítem (se sube solo al Guardar) */}
                <ItemImageField
                  value={imagen}
                  onChange={setImagen}
                  disabled={submitting}
                  itemName={formData.nombre}
                />
              </div>
            )}

            {/* PASO 2: ESPECIFICACIONES */}
            {pasoActual === 2 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #e2e8f0)', paddingBottom: '8px', marginBottom: '2px' }}>
                  <h4 style={{ margin: 0, fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-h, #013a52)' }}>
                    FICHA TÉCNICA Y UBICACIÓN
                  </h4>
                </div>

                {/* FILA 1: Marca | Modelo y Serial */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Marca / Fabricante
                    </label>
                    <input
                      type="text"
                      name="marca"
                      placeholder="Ej. Uni-T, Fluke, Arduino, Yihua"
                      value={formData.marca}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                        Modelo
                      </label>
                      <input
                        type="text"
                        name="modelo"
                        placeholder="Ej. UT61E+"
                        value={formData.modelo}
                        onChange={handleChange}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1.5px solid var(--line, #cbd5e1)',
                          backgroundColor: 'var(--surface, #ffffff)',
                          color: 'var(--text, #0f172a)',
                          fontSize: '13px',
                          fontFamily: "'Poppins', sans-serif",
                          fontWeight: 500,
                          outline: 'none',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                        Serial (S/N)
                      </label>
                      <input
                        type="text"
                        name="serial"
                        placeholder="Ej. UT2026-001"
                        value={formData.serial}
                        onChange={handleChange}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          border: '1.5px solid var(--line, #cbd5e1)',
                          backgroundColor: 'var(--surface, #ffffff)',
                          color: 'var(--text, #0f172a)',
                          fontSize: '13px',
                          fontFamily: "'Poppins', sans-serif",
                          fontWeight: 500,
                          outline: 'none',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* FILA 2: Sede y Ubicación Física */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Sede *
                    </label>
                    <select
                      name="sede"
                      value={formData.sede || ''}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--bg-input, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                    >
                      <option value="">Seleccione una sede...</option>
                      {sedesOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Contenedor / Ubicación física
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
                      placeholder="Ej. D3-4.3 o Laboratorio de Robótica..."
                      emptyLabel="Sin contenedor específico"
                    />
                  </div>
                </div>

                {/* FILA 3: Estado Operativo | Responsable / Custodio */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Estado operativo *
                    </label>
                    <select
                      name="estado"
                      value={formData.estado}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                    >
                      {ESTADOS_OPERATIVOS.map((est) => (
                        <option key={est} value={est}>{est}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Responsable o custodio asignado
                    </label>
                    <input
                      type="text"
                      name="responsable"
                      placeholder="Ej. Docente STEAM o Taller Medellín"
                      value={formData.responsable}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        fontWeight: 500,
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* PASO 3: ADQUISICIÓN Y NOTAS */}
            {pasoActual === 3 && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line, #e2e8f0)', paddingBottom: '8px', marginBottom: '2px' }}>
                  <h4 style={{ margin: 0, fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-h, #013a52)' }}>
                    CONTROL FINANCIERO Y OBSERVACIONES
                  </h4>
                </div>

                {/* FILA 1: Fecha de Adquisición | Valor / Costo Estimado (COP) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Fecha de adquisición
                    </label>
                    <input
                      type="date"
                      name="fecha_adquisicion"
                      value={formData.fecha_adquisicion}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        outline: 'none',
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Valor o costo estimado (COP)
                    </label>
                    <input
                      type="text"
                      name="valor_estimado"
                      placeholder="Ej. 380000"
                      value={formData.valor_estimado}
                      onChange={handleChange}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1.5px solid var(--line, #cbd5e1)',
                        backgroundColor: 'var(--surface, #ffffff)',
                        color: 'var(--text, #0f172a)',
                        fontSize: '13px',
                        fontFamily: "'Poppins', sans-serif",
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                {/* FILA 2: Observaciones / Especificaciones Técnicas */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                    Especificaciones técnicas y observaciones
                  </label>
                  <textarea
                    name="observaciones"
                    rows={3}
                    placeholder="Especificaciones técnicas, rango de medición, accesorios incluidos o notas de calibración..."
                    value={formData.observaciones}
                    onChange={handleChange}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: '1.5px solid var(--line, #cbd5e1)',
                      backgroundColor: 'var(--surface, #ffffff)',
                      color: 'var(--text, #0f172a)',
                      fontSize: '12.5px',
                      fontFamily: "'Poppins', sans-serif",
                      resize: 'none',
                      outline: 'none',
                    }}
                    onFocus={(e) => (e.target.style.borderColor = '#abd037')}
                    onBlur={(e) => (e.target.style.borderColor = 'var(--line, #cbd5e1)')}
                  />
                </div>
              </div>
            )}
          </div>

          {/* FOOTER DE NAVEGACIÓN FIJO */}
          <div
            style={{
              padding: '14px 22px',
              backgroundColor: 'var(--surface-2, #f8fafc)',
              borderTop: '1px solid var(--line, #e2e8f0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexShrink: 0,
            }}
          >
            {/* Izquierda: Cancelar (y Anterior si paso > 1) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                style={{
                  padding: '9px 18px',
                  borderRadius: '11px',
                  border: '1.5px solid var(--line, #cbd5e1)',
                  backgroundColor: 'transparent',
                  color: 'var(--text-dim, #6d6e71)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  fontFamily: "'Poppins', sans-serif",
                  transition: 'all 0.15s ease',
                }}
              >
                Cancelar
              </button>

              {pasoActual > 1 && (
                <button
                  key="btn-prev-step"
                  type="button"
                  disabled={submitting}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPasoActual((prev) => Math.max(1, prev - 1));
                  }}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '11px',
                    border: '1.5px solid var(--line, #cbd5e1)',
                    backgroundColor: 'var(--surface, #ffffff)',
                    color: 'var(--text, #0f172a)',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    fontFamily: "'Poppins', sans-serif",
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span>←</span> Anterior
                </button>
              )}
            </div>

            {/* Derecha: Siguiente (pasos 1 y 2) o Registrar / Guardar (paso 3) */}
            <div>
              {pasoActual < 3 ? (
                <button
                  key="btn-next-step"
                  type="button"
                  disabled={submitting}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (validarPaso(pasoActual)) {
                      setPasoActual((prev) => Math.min(3, prev + 1));
                    }
                  }}
                  className="bg-[#abd037] hover:bg-[#96b82d] text-[#013a52] font-semibold"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 22px',
                    borderRadius: '11px',
                    backgroundColor: '#abd037',
                    color: '#013a52',
                    border: 'none',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(171, 208, 55, 0.4)',
                    fontFamily: "'Poppins', sans-serif",
                    transition: 'all 0.2s ease',
                  }}
                >
                  <span>Siguiente</span>
                  <span>→</span>
                </button>
              ) : (
                <button
                  key="btn-submit-form"
                  type="submit"
                  disabled={submitting}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 22px',
                    borderRadius: '11px',
                    backgroundColor: btnHover ? currentTheme.buttonHover : currentTheme.buttonBg,
                    color: currentTheme.buttonText,
                    border: 'none',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    boxShadow: `0 4px 14px ${currentTheme.buttonBg}44`,
                    fontFamily: "'Poppins', sans-serif",
                    transition: 'all 0.3s ease',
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
                      <Loader2 size={16} className="animate-spin" style={{ color: currentTheme.buttonText }} />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} style={{ strokeWidth: 2.3, color: currentTheme.buttonText }} />
                      <span>{isEditing ? 'Guardar Cambios' : 'Registrar Equipo de Electrónica'}</span>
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
