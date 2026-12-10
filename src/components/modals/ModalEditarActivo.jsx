import React, { useState, useEffect, useMemo } from 'react';
import { X, Laptop, Loader2, CheckCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { supabase } from '../../services/supabase';
import { inventoryApi } from '../../services/inventoryApi';
import {
  registrarAuditoria,
  buildChangeSummary,
  CAMPOS_CONFIG_ACTIVOS,
} from '../../services/historyAuditService';
import ProgramAreaBadge, { ProgramAreaSelect } from '../common/ProgramAreaBadge';
import { getProgramHeaderTheme, getProgramTheme } from '../../utils/programThemes';
import { resolveNormalizedSede, buildSedeOptions } from '../../utils/sedeUtils';
import ContenedorEstanteSelect from '../common/ContenedorEstanteSelect';
import ItemImageField from '../ItemImageField';
import { normalizeUbicacionEstante } from '../../utils/ubicacionEstante';

const CATEGORIAS_TECNOLOGICAS = [
  'Portátiles',
  'Tablets',
  'Proyectores',
  'Pantallas / Monitores',
  'Computadores de Escritorio',
  'Servidores & Redes',
  'Accesorios Tecnológicos',
  'Otro Equipo Tecnológico',
];

const CONDICIONES_TECNOLOGICAS = [
  'Excelente / Nuevo',
  'Bueno',
  'Regular',
  'Requiere Reparación',
];

const ESTADOS_OPERATIVOS = [
  'Disponible',
  'En campo / Prestado',
  'En mantenimiento',
  'De baja',
];

export default function ModalEditarActivo({
  isOpen,
  onClose,
  activo,
  equipo,
  onSaveSuccess,
  onSave,
  formData: externalFormData,
  setFormData: externalSetFormData,
  pasoActual: propPasoActual,
  setPasoActual: propSetPasoActual,
  onSubmit: externalOnSubmit,
  submitting: externalSubmitting,
  sedes: propSedes,
  contenedores = [],
  onOpenGestionContenedores,
  // Foto principal (opcional): el padre guarda el estado y la sube al Guardar
  imagen = null,
  onImagenChange = null,
}) {
  const { showEditSuccess, showError } = useToast();
  const itemActivo = activo || equipo;

  const [internalSubmitting, setInternalSubmitting] = useState(false);
  const [btnHover, setBtnHover] = useState(false);
  const [internalPasoActual, setInternalPasoActual] = useState(1);

  const pasoActual = propPasoActual !== undefined ? propPasoActual : internalPasoActual;
  const setPasoActual = propSetPasoActual || setInternalPasoActual;

  const [internalFormData, setInternalFormData] = useState({
    placa: '',
    nombre: '',
    categoria: 'Portátiles',
    condicion: 'Bueno',
    estado: 'Disponible',
    area_asignada: 'Nuevas Tecnologías',
    sede: 'Medellín',
    ubicacion: 'Sala de Sistemas / Oficina Medellín',
    responsable: 'Bodega Central',
    marca: '',
    modelo: '',
    serial: '',
    cantidad: 1,
    fecha_adquisicion: '',
    valor_estimado: '',
    observaciones: '',
  });

  const isControlledForm = Boolean(externalFormData && externalSetFormData);
  const formData = isControlledForm ? externalFormData : internalFormData;
  const setFormData = isControlledForm ? externalSetFormData : setInternalFormData;
  const isSubmitting = externalSubmitting !== undefined ? externalSubmitting : internalSubmitting;
  const sedesOptions = useMemo(() => buildSedeOptions(propSedes, formData.sede), [propSedes, formData.sede]);

  useEffect(() => {
    if (!isOpen || !itemActivo) {
      setPasoActual(1);
      return;
    }

    setPasoActual(1);

    const sedeReal = resolveNormalizedSede(itemActivo, propSedes, 'Medellín');
    const condicionReal = itemActivo.condicion || itemActivo.condicion_fisica || itemActivo.estado_fisico || 'Bueno';
    const estadoReal = itemActivo.estado_operativo || itemActivo.estado || (itemActivo.status === 'prestado' ? 'En campo / Prestado' : 'Disponible');

    const mapped = {
      placa: itemActivo.placa || itemActivo.codigo || itemActivo.code || itemActivo.id || '',
      nombre: itemActivo.nombre || itemActivo.elemento || itemActivo.equipo || itemActivo.material || itemActivo.name || '',
      categoria: itemActivo.categoria || itemActivo.category || 'Portátiles',
      condicion: condicionReal,
      estado: estadoReal,
      area_asignada: itemActivo.area_asignada || itemActivo.area_proceso || itemActivo.area || 'Nuevas Tecnologías',
      sede: sedeReal,
      ubicacion: normalizeUbicacionEstante(itemActivo.ubicacion || itemActivo.ubicacion_estante || sedeReal),
      ubicacion_estante: normalizeUbicacionEstante(itemActivo.ubicacion_estante || ''),
      responsable: itemActivo.responsable || itemActivo.custodio || 'Bodega Central',
      marca: itemActivo.marca || '',
      modelo: itemActivo.modelo || itemActivo.model || '',
      serial: itemActivo.serial || '',
      cantidad: Number(itemActivo.cantidad ?? 1),
      fecha_adquisicion: itemActivo.fecha_compra
        ? String(itemActivo.fecha_compra).split('T')[0]
        : itemActivo.fecha_adquisicion
          ? String(itemActivo.fecha_adquisicion).split('T')[0]
          : '',
      valor_estimado: itemActivo.valor_compra !== undefined && itemActivo.valor_compra !== null
        ? String(itemActivo.valor_compra)
        : itemActivo.valor_estimado !== undefined && itemActivo.valor_estimado !== null
          ? String(itemActivo.valor_estimado)
          : '',
      observaciones: itemActivo.observaciones || itemActivo.descripcion || itemActivo.notas || '',
    };

    if (isControlledForm) {
      setFormData((prev) => ({ ...prev, ...mapped }));
    } else {
      setInternalFormData(mapped);
    }
  }, [isOpen, itemActivo, isControlledForm]);

  if (!isOpen || !itemActivo) return null;

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData((prev) => {
      const val = type === 'number'
        ? (value === '' ? '' : Math.max(0, Number(value)))
        : value;
      return { ...prev, [name]: val };
    });
  };

  const validarPaso = (paso) => {
    if (paso === 1) {
      const nombreLimpio = (formData.nombre || '').trim();
      const placaLimpia = (formData.placa || itemActivo.placa || itemActivo.id || '').trim().toUpperCase();
      if (!nombreLimpio) {
        showError('Validación', 'El nombre del equipo tecnológico es obligatorio.');
        return false;
      }
      if (!placaLimpia) {
        showError('Validación', 'La placa o código del equipo es obligatoria.');
        return false;
      }
      return true;
    }
    if (paso === 2) {
      const serialLimpio = (formData.serial || '').trim();
      if (!serialLimpio) {
        showError('Validación', 'El serial del fabricante es obligatorio.');
        return false;
      }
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

    if (externalOnSubmit) {
      return externalOnSubmit(e);
    }

    const nombreLimpio = (formData.nombre || '').trim();
    const placaLimpia = (formData.placa || itemActivo.placa || itemActivo.id || '').trim().toUpperCase();
    const serialLimpio = (formData.serial || '').trim();

    if (!nombreLimpio) {
      showError('Validación', 'El nombre del equipo tecnológico es obligatorio.');
      setPasoActual(1);
      return;
    }

    if (!placaLimpia) {
      showError('Validación', 'La placa o código del equipo es obligatoria.');
      setPasoActual(1);
      return;
    }

    if (!serialLimpio) {
      showError('Validación', 'El serial del fabricante es obligatorio.');
      setPasoActual(2);
      return;
    }

    try {
      setInternalSubmitting(true);

      const areaAsignada = (typeof formData.area_asignada === 'string' && formData.area_asignada)
        ? formData.area_asignada
        : ((typeof formData.area === 'string' && formData.area) ? formData.area : 'Nuevas Tecnologías');
      const payload = {
        nombre: nombreLimpio,
        placa: placaLimpia,
        marca: formData.marca?.trim() || formData.categoria,
        modelo: formData.modelo?.trim() || 'Estándar',
        serial: serialLimpio,
        categoria: formData.categoria || 'Portátiles',
        condicion: formData.condicion || 'Bueno',
        estado: formData.estado || 'Disponible',
        area_asignada: areaAsignada,
        area: areaAsignada,
        ubicacion: normalizeUbicacionEstante(formData.ubicacion || formData.ubicacion_estante || '') || 'Oficina Medellín',
        ubicacion_estante: normalizeUbicacionEstante(formData.ubicacion_estante || '') || null,
        sede: formData.sede || 'Medellín',
        responsable: formData.responsable?.trim() || 'Bodega Central',
        custodio: formData.responsable?.trim() !== 'Bodega Central' ? formData.responsable?.trim() : null,
        fecha_compra: formData.fecha_adquisicion || null,
        fecha_adquisicion: formData.fecha_adquisicion || null,
        valor_compra: formData.valor_estimado !== '' ? Number(formData.valor_estimado) : null,
        observaciones: formData.observaciones?.trim() || '',
        descripcion: formData.observaciones?.trim() || '',
      };

      const targetId = itemActivo.dbId || (itemActivo.id && !String(itemActivo.id).startsWith('eq-') ? itemActivo.id : null);
      await inventoryApi.updateActivo(placaLimpia, { ...payload, ...(targetId ? { id: targetId } : {}) });

      try {
        const resumen = buildChangeSummary(itemActivo, payload, CAMPOS_CONFIG_ACTIVOS);
        await registrarAuditoria({
          tipo: 'Actualización',
          elemento: nombreLimpio || placaLimpia,
          id_referencia: placaLimpia,
          cantidad: 1,
          sede: payload.sede || 'Medellín',
          motivo: resumen || `Actualización de equipo tecnológico (${placaLimpia})`,
        });
      } catch (_) { }

      if (onSave) {
        await onSave({ ...itemActivo, ...payload });
      } else if (onSaveSuccess) {
        await onSaveSuccess({ ...itemActivo, ...payload });
      }

      onClose();
      showEditSuccess(nombreLimpio || placaLimpia);
    } catch (err) {
      console.error('Error al guardar equipo:', err);
      showError('Error al guardar cambios', err.message || 'Error desconocido');
    } finally {
      setInternalSubmitting(false);
    }
  };

  const activeArea =
    typeof formData.area_asignada === 'string'
      ? formData.area_asignada
      : (typeof formData.area === 'string' ? formData.area : 'Nuevas Tecnologías');
  const currentTheme = getProgramTheme(activeArea, 'NT');
  const headerTheme = getProgramHeaderTheme(activeArea, 'NT');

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
                <Laptop size={22} style={{ strokeWidth: 2.3 }} />
              )}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, letterSpacing: '0.01em', color: headerTheme.textColor, transition: 'color 0.3s ease' }}>
                Editar Equipo Tecnológico
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: headerTheme.subtextColor, transition: 'color 0.3s ease' }}>
                Modifica los datos del equipo y sus especificaciones técnicas institucionales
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
                      Nombre del equipo tecnológico *
                    </label>
                    <input
                      type="text"
                      name="nombre"
                      required
                      placeholder="Ej. Computador Portátil Lenovo ThinkPad E14"
                      value={formData.nombre || ''}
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
                        Activo institucional
                      </span>
                    </div>
                    <input
                      type="text"
                      name="placa"
                      required
                      value={formData.placa || ''}
                      onChange={handleChange}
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
                  </div>
                </div>

                {/* FILA 2: Categoría / Tipo | Cantidad y Condición */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-h, #013a52)', marginBottom: '4px' }}>
                      Categoría o tipo *
                    </label>
                    <select
                      name="categoria"
                      value={formData.categoria || 'Portátiles'}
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
                      {CATEGORIAS_TECNOLOGICAS.map((cat) => (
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
                        value={formData.cantidad || 1}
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
                        value={formData.condicion || 'Bueno'}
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
                      >
                        {CONDICIONES_TECNOLOGICAS.map((c) => (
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
                      area={typeof formData.area_asignada === 'string' ? formData.area_asignada : (formData.area || 'Nuevas Tecnologías')}
                      size="sm"
                    />
                  </div>
                  <ProgramAreaSelect
                    label={null}
                    showPreview={false}
                    value={typeof formData.area_asignada === 'string' ? formData.area_asignada : (formData.area || 'Nuevas Tecnologías')}
                    onChange={(e) => {
                      const val = typeof e === 'string' ? e : e?.target?.value || '';
                      setFormData((prev) => ({ ...prev, area_asignada: val, area: val }));
                    }}
                    required
                  />
                </div>

                {typeof onImagenChange === 'function' && (
                  <ItemImageField
                    value={imagen}
                    onChange={onImagenChange}
                    disabled={isSubmitting}
                    itemName={formData.nombre}
                  />
                )}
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
                      placeholder="Ej. Lenovo, HP, Dell, Apple, Epson"
                      value={formData.marca || ''}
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
                        placeholder="Ej. ThinkPad E14"
                        value={formData.modelo || ''}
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
                        Serial (S/N) *
                      </label>
                      <input
                        type="text"
                        name="serial"
                        required
                        placeholder="Ej. PF2B3XYZ"
                        value={formData.serial || ''}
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
                      value={formData.ubicacion_estante || formData.ubicacion || ''}
                      contenedores={contenedores}
                      onOpenGestionContenedores={onOpenGestionContenedores}
                      onChange={(nextVal) =>
                        setFormData((prev) => ({
                          ...prev,
                          ubicacion_estante: nextVal,
                          ubicacion: nextVal,
                        }))
                      }
                      placeholder="Ej. D3-4.3 o Sala de Sistemas..."
                      emptyLabel="Oficina / Bodega estándar"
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
                      value={formData.estado || 'Disponible'}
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
                      placeholder="Ej. Bodega Central"
                      value={formData.responsable || ''}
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
                      value={formData.fecha_adquisicion || ''}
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
                      placeholder="Ej. 2500000"
                      value={formData.valor_estimado || ''}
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
                    placeholder="Detalles adicionales, procesador, RAM, almacenamiento, notas..."
                    value={formData.observaciones || ''}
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
                disabled={isSubmitting}
                style={{
                  padding: '9px 18px',
                  borderRadius: '11px',
                  border: '1.5px solid var(--line, #cbd5e1)',
                  backgroundColor: 'transparent',
                  color: 'var(--text-dim, #6d6e71)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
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
                  disabled={isSubmitting}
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
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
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

            {/* Derecha: Siguiente (pasos 1 y 2) o Guardar Cambios (paso 3) */}
            <div>
              {pasoActual < 3 ? (
                <button
                  key="btn-next-step"
                  type="button"
                  disabled={isSubmitting}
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
                  disabled={isSubmitting}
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
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: `0 4px 14px ${currentTheme.buttonBg}44`,
                    fontFamily: "'Poppins', sans-serif",
                    transition: 'all 0.3s ease',
                  }}
                  onMouseEnter={() => {
                    if (!isSubmitting) setBtnHover(true);
                  }}
                  onMouseLeave={() => {
                    if (!isSubmitting) setBtnHover(false);
                  }}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" style={{ color: currentTheme.buttonText }} />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} style={{ strokeWidth: 2.3, color: currentTheme.buttonText }} />
                      <span>Guardar Cambios</span>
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
