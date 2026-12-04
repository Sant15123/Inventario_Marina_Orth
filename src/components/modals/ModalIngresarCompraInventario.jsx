import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Laptop,
  Cpu,
  PackagePlus,
  FileText,
  Layers,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  AlertCircle,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import inventoryApi from '../../services/inventoryApi';
import { useToast } from '../../context/ToastContext';
import { SUBCATEGORIAS_CONSUMIBLES_ROBOTICA } from '../../constants/consumibles';
import { ProgramAreaSelect } from '../common/ProgramAreaBadge';

const SEDES_DEFAULT = ['Medellín', 'Carmen de Viboral', 'San Jerónimo', 'El Retiro', 'La Ceja', 'Santuario'];

const SECCIONES_INVENTARIO = [
  {
    id: 'activos',
    tabla: 'activos',
    tabSlug: 'equipos',
    titulo: 'Activos Tecnológicos',
    subtitulo: 'Equipos de cómputo, portátiles, tablets y proyectores',
    codigoEjemplo: 'ACT-FMO-XXX',
    Icon: Laptop,
    accent: '#0284c7',
    headerBg: '#013a52',
    headerText: '#ffffff',
    accentBorder: '#2cacd0',
    badgeBg: 'rgba(44, 172, 208, 0.16)',
    badgeText: '#0369a1',
  },
  {
    id: 'equipos_electronica',
    tabla: 'equipos_electronica',
    tabSlug: 'electronica',
    titulo: 'Equipos de Electrónica & Instrumentación',
    subtitulo: 'Osciloscopios, multímetros, fuentes, cautines y placas reutilizables',
    codigoEjemplo: 'ELE-FMO-XXX',
    Icon: Cpu,
    accent: '#0891b2',
    headerBg: '#013a52',
    headerText: '#ffffff',
    accentBorder: '#2cacd0',
    badgeBg: 'rgba(6, 182, 212, 0.16)',
    badgeText: '#0e7490',
  },
  {
    id: 'consumibles',
    tabla: 'consumibles',
    tabSlug: 'consumibles',
    titulo: 'Consumibles de Robótica',
    subtitulo: 'Sensores, cables, filamento, baterías e insumos (nuevo o sumar stock)',
    codigoEjemplo: 'RobXXXX',
    Icon: PackagePlus,
    accent: '#65a30d',
    headerBg: '#013a52',
    headerText: '#ffffff',
    accentBorder: '#abd037',
    badgeBg: 'rgba(171, 208, 55, 0.22)',
    badgeText: '#3f6212',
    supportsSumar: true,
  },
  {
    id: 'papeleria',
    tabla: 'papeleria',
    tabSlug: 'papeleria',
    titulo: 'Papelería',
    subtitulo: 'Insumos de oficina, papelería STEAM y útiles (nuevo o sumar stock)',
    codigoEjemplo: 'PapeXXXX',
    Icon: FileText,
    accent: '#7C3AED',
    headerBg: '#5b21b6',
    headerText: '#ffffff',
    accentBorder: '#a78bfa',
    badgeBg: 'rgba(124, 58, 237, 0.15)',
    badgeText: '#6d28d9',
    supportsSumar: true,
  },
  {
    id: 'mobiliario',
    tabla: 'mobiliario',
    tabSlug: 'mobiliario',
    titulo: 'Mobiliario y Enseres',
    subtitulo: 'Mesas, sillas, estanterías, lockers y equipamiento físico',
    codigoEjemplo: 'MOB-XXXX',
    Icon: Layers,
    accent: '#16a34a',
    headerBg: '#065f46',
    headerText: '#ffffff',
    accentBorder: '#34d399',
    badgeBg: 'rgba(22, 163, 74, 0.16)',
    badgeText: '#15803d',
  },
];

const CATEGORIAS_ACTIVOS = [
  'Portátiles',
  'Tablets',
  'Proyectores',
  'Pantallas / Monitores',
  'Computadores de Escritorio',
  'Servidores & Redes',
  'Accesorios Tecnológicos',
  'Otro Equipo Tecnológico',
];

const SUBCATEGORIAS_ELECTRONICA = [
  'Instrumentación',
  'Placas de Desarrollo',
  'Herramienta Electrónica',
  'Kits Programables / STEAM',
  'Fuentes & Osciloscopios',
  'Sensores Especiales Reutilizables',
  'Otro Equipo Electrónico',
];

const CATEGORIAS_MOBILIARIO = [
  'Mesas y Escritorios',
  'Sillas y Bancos',
  'Archivadores y Lockers',
  'Estanterías',
  'Tableros',
  'Otros',
];

const MATERIALES_MOBILIARIO = [
  'Madera / MDF',
  'Metal / Acero',
  'Plástico / Polipropileno',
  'Malla / Ergonómico',
  'Mixto (Metal y Madera)',
  'Otro',
];

const detectarSeccionSugerida = (solicitud, item) => {
  const catRaw = String(
    item?.categoria_destino ||
      item?.categoria_sugerida ||
      solicitud?.categoria_destino ||
      solicitud?.categoria ||
      ''
  )
    .toLowerCase()
    .trim();
  const nombreRaw = String(item?.nombre || item?.nombre_sugerido || solicitud?.nombre_producto || '')
    .toLowerCase()
    .trim();

  if (catRaw.includes('mobil') || nombreRaw.includes('mesa') || nombreRaw.includes('silla') || nombreRaw.includes('estant')) {
    return 'mobiliario';
  }
  if (catRaw.includes('pape')) return 'papeleria';
  if (catRaw.includes('activo') || catRaw.includes('comput') || catRaw.includes('portatil') || catRaw.includes('tablet')) {
    return 'activos';
  }
  if (catRaw.includes('electron')) return 'equipos_electronica';
  return 'consumibles';
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const buildRadicado = (sol) => {
  if (!sol) return 'SC-N/A';
  if (sol.radicado) return String(sol.radicado).toUpperCase();
  const clean = String(sol.id || '').replace(/^#|^SC-|^SOL-/i, '').replace(/-/g, '').trim();
  return clean ? `SC-${clean.slice(0, 8).toUpperCase()}` : 'SC-COMPRA';
};

const getCleanSolicitudId = (sol) => {
  const str = String(sol?.id || sol?.solicitud_id || '').trim();
  const match = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match ? match[0] : str;
};

export default function ModalIngresarCompraInventario({
  isOpen,
  onClose,
  solicitud,
  itemsInventario = [],
  sedes = SEDES_DEFAULT,
  onItemIngresado,
}) {
  const { showSuccess, showError } = useToast();

  const itemsList = useMemo(() => {
    if (!solicitud) return [];
    if (Array.isArray(solicitud.items) && solicitud.items.length > 0) return solicitud.items;
    if (Array.isArray(solicitud.items_solicitud) && solicitud.items_solicitud.length > 0) {
      return solicitud.items_solicitud;
    }
    return [
      {
        id: solicitud.id,
        nombre: solicitud.nombre_producto || solicitud.justificacion || 'Producto adquirido',
        cantidad_solicitada: Number(solicitud.cantidad_solicitada || solicitud.cantidad) || 1,
        cantidad_aprobada: Number(solicitud.cantidad_aprobada || solicitud.cantidad_solicitada || solicitud.cantidad) || 1,
        categoria_destino: solicitud.categoria_destino || 'consumibles',
        ingresado_inventario: Boolean(solicitud.ingresado_inventario),
      },
    ];
  }, [solicitud]);

  const initialPendingIndex = useMemo(() => {
    const idx = itemsList.findIndex((it) => !it?.ingresado_inventario);
    return idx >= 0 ? idx : 0;
  }, [itemsList]);

  const [itemIndex, setItemIndex] = useState(0);
  const [paso, setPaso] = useState(1); // 1 = Selector de sección, 2 = Formulario específico
  const [seccionDestino, setSeccionDestino] = useState('consumibles');
  const [modoConsumible, setModoConsumible] = useState('nuevo'); // 'nuevo' | 'sumar'
  const [existingItemId, setExistingItemId] = useState('');
  const [existingFilter, setExistingFilter] = useState('');
  const [catalogoConsumibles, setCatalogoConsumibles] = useState([]);
  const [catalogoPapeleria, setCatalogoPapeleria] = useState([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [loadingCodigo, setLoadingCodigo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState({});

  const currentItem = itemsList[itemIndex] || itemsList[0] || {};
  const seccionMeta = SECCIONES_INVENTARIO.find((s) => s.id === seccionDestino) || SECCIONES_INVENTARIO[2];

  // Cargar catálogos reales de consumibles y papelería al abrir (para códigos consecutivos y opción "Sumar stock")
  useEffect(() => {
    if (!isOpen || !solicitud) return;
    setItemIndex(initialPendingIndex);
    setPaso(1);
    setErrorMsg('');

    let active = true;
    const loadCatalogs = async () => {
      setLoadingCatalogs(true);
      try {
        const [consRes, papeRes] = await Promise.allSettled([
          inventoryApi.getConsumibles(),
          inventoryApi.getPapeleria(),
        ]);
        if (!active) return;
        if (consRes.status === 'fulfilled' && Array.isArray(consRes.value)) {
          setCatalogoConsumibles(consRes.value);
        }
        if (papeRes.status === 'fulfilled' && Array.isArray(papeRes.value)) {
          setCatalogoPapeleria(papeRes.value);
        }
      } catch (_) {}
      if (active) setLoadingCatalogs(false);
    };
    loadCatalogs();
    return () => {
      active = false;
    };
  }, [isOpen, solicitud?.id, initialPendingIndex]);

  // Pre-seleccionar sección sugerida cada vez que cambie el ítem actual
  useEffect(() => {
    if (!isOpen || !solicitud) return;
    const item = itemsList[itemIndex] || itemsList[0];
    const sugerida = detectarSeccionSugerida(solicitud, item);
    setSeccionDestino(sugerida);
    setModoConsumible('nuevo');
    setExistingItemId('');
    setExistingFilter('');
    setErrorMsg('');
  }, [isOpen, solicitud?.id, itemIndex]);

  const existingListForSection = useMemo(() => {
    if (seccionDestino === 'consumibles') {
      const fromCons = Array.isArray(catalogoConsumibles) && catalogoConsumibles.length > 0
        ? catalogoConsumibles
        : (itemsInventario || []).filter((it) => it.itemType !== 'equipo' && !String(it.id || '').toLowerCase().startsWith('pape'));
      return fromCons.filter((c) => !String(c.id || '').toLowerCase().startsWith('pape'));
    }
    if (seccionDestino === 'papeleria') {
      return Array.isArray(catalogoPapeleria) ? catalogoPapeleria : [];
    }
    return [];
  }, [seccionDestino, catalogoConsumibles, catalogoPapeleria, itemsInventario]);

  const filteredExistingList = useMemo(() => {
    const q = existingFilter.trim().toLowerCase();
    if (!q) return existingListForSection;
    return existingListForSection.filter((it) => {
      const idStr = String(it.id || it.codigo || '').toLowerCase();
      const nameStr = String(it.material || it.nombre || it.name || '').toLowerCase();
      return idStr.includes(q) || nameStr.includes(q);
    });
  }, [existingListForSection, existingFilter]);

  const sedesOpciones = useMemo(() => {
    const base = Array.isArray(sedes) && sedes.length > 0 ? sedes : SEDES_DEFAULT;
    const solSede = solicitud?.sede_destino || solicitud?.sede;
    if (solSede && !base.includes(solSede)) return [solSede, ...base];
    return base;
  }, [sedes, solicitud]);

  // Pre-llenar formulario del Paso 2 según la sección elegida
  const prepararFormularioPaso2 = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setErrorMsg('');
    const item = itemsList[itemIndex] || itemsList[0] || {};
    const radicado = buildRadicado(solicitud);
    const cantAprobada = Number(item.cantidad_aprobada ?? item.cantidad_solicitada ?? item.cantidad ?? solicitud?.cantidad_aprobada ?? solicitud?.cantidad) || 1;
    const sedeSol = solicitud?.sede_destino || solicitud?.sede || sedesOpciones[0] || 'Medellín';
    const proveedorSol = solicitud?.proveedor || '';
    const facturaSol = solicitud?.numero_factura_orden || '';
    const fechaCompraSol = solicitud?.fecha_compra ? String(solicitud.fecha_compra).slice(0, 10) : todayIso();
    const valorCompraSol = Number(solicitud?.valor_final_compra) || ((Number(item.precio_estimado_unitario || item.precio_estimado) || 0) * cantAprobada) || '';
    const proyectoSol = solicitud?.proyecto_steam || solicitud?.proyecto_steam_id || 'Robótica';
    const nombreItem = item.nombre || item.nombre_sugerido || item.nombre_item || solicitud?.nombre_producto || 'Artículo adquirido';
    const notaPrellenada = `Ingreso desde Compra ${radicado}${proveedorSol ? ` | Proveedor: ${proveedorSol}` : ''}${facturaSol ? ` | Factura/Orden: ${facturaSol}` : ''}`;

    const baseDraft = {
      nombre: nombreItem,
      material: nombreItem,
      cantidad: cantAprobada,
      disponible: cantAprobada,
      minimo: seccionDestino === 'papeleria' ? 3 : 5,
      sede: sedeSol,
      ubicacion: seccionDestino === 'equipos_electronica' ? 'Laboratorio de Robótica' : seccionDestino === 'mobiliario' ? 'Área General' : sedeSol,
      ubicacion_estante: 'Recepción / Bodega',
      area: proyectoSol,
      area_asignada: seccionDestino === 'papeleria' ? 'TeachLabs' : proyectoSol,
      fecha_adquisicion: fechaCompraSol,
      fecha_compra: fechaCompraSol,
      valor_estimado: valorCompraSol !== '' ? String(valorCompraSol) : '',
      valor_compra: valorCompraSol !== '' ? String(valorCompraSol) : '',
      proveedor: proveedorSol,
      responsable: 'Bodega Central',
      observaciones: notaPrellenada,
      descripcion: solicitud?.justificacion || solicitud?.motivo || notaPrellenada,
      caracteristicas: facturaSol ? `Factura/Orden: ${facturaSol}` : '',
      condicion: seccionDestino === 'papeleria' ? 'Nuevos' : (seccionDestino === 'mobiliario' || seccionDestino === 'consumibles' ? 'Nuevo' : 'Excelente / Nuevo'),
      condicion_fisica: 'Excelente / Nuevo',
      estado: seccionDestino === 'consumibles' || seccionDestino === 'papeleria' ? 'Bueno' : 'Disponible',
      estado_operativo: 'Disponible',
      categoria: seccionDestino === 'activos'
        ? 'Portátiles'
        : seccionDestino === 'mobiliario'
        ? 'Mesas y Escritorios'
        : seccionDestino === 'papeleria'
        ? 'Papelería'
        : 'Componentes Electrónicos',
      subcategoria: seccionDestino === 'equipos_electronica' ? 'Instrumentación' : 'Mesas y Escritorios',
      marca: '',
      modelo: '',
      serial: '',
      material_fabricacion: 'Madera / MDF',
      color: '',
      dimensiones: '',
      en_contabilidad: true,
      placa: '',
      codigo: '',
      id: '',
      fecha_vencimiento_garantia: '',
    };

    setFormData(baseDraft);
    setPaso(2);

    // Autocalcular consecutivo oficial según la sección seleccionada
    setLoadingCodigo(true);
    try {
      if (seccionDestino === 'equipos_electronica') {
        const res = await inventoryApi.getSiguientePlacaElectronica();
        if (res?.placa) {
          setFormData((prev) => ({ ...prev, placa: res.placa }));
        }
      } else if (seccionDestino === 'mobiliario') {
        const res = await inventoryApi.getSiguientePlacaMobiliario();
        if (res?.placa) {
          setFormData((prev) => ({ ...prev, codigo: res.placa, placa: res.placa }));
        }
      } else if (seccionDestino === 'activos') {
        const nums = (itemsInventario || [])
          .flatMap((it) => (Array.isArray(it.units) && it.units.length > 0 ? it.units : [it]))
          .map((u) => {
            const raw = String(u.placa || u.code || u.id || '');
            const m = raw.match(/ACT-FMO-(\d+)/i) || raw.match(/^P(\d+)$/i);
            return m ? parseInt(m[1], 10) : 0;
          })
          .filter((n) => Number.isFinite(n) && n > 0);
        const nextNum = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
        const nextPlaca = `ACT-FMO-${String(nextNum).padStart(3, '0')}`;
        setFormData((prev) => ({ ...prev, placa: nextPlaca }));
      } else if (seccionDestino === 'consumibles') {
        const nums = (existingListForSection || [])
          .map((c) => String(c.id || c.codigo || '').match(/^Rob(\d+)$/i))
          .filter(Boolean)
          .map((m) => parseInt(m[1], 10));
        const nextNum = (nums.length > 0 ? Math.max(...nums) : 142) + 1;
        setFormData((prev) => ({ ...prev, id: `Rob${String(nextNum).padStart(4, '0')}` }));
      } else if (seccionDestino === 'papeleria') {
        const nums = (existingListForSection || [])
          .map((p) => String(p.id || p.codigo || '').match(/^Pape(\d+)$/i))
          .filter(Boolean)
          .map((m) => parseInt(m[1], 10));
        const nextNum = (nums.length > 0 ? Math.max(...nums) : 2000) + 1;
        setFormData((prev) => ({ ...prev, id: `Pape${String(nextNum).padStart(4, '0')}` }));
      }
    } catch (_) {
      // Silencioso: el admin puede editar el código manualmente
    } finally {
      setLoadingCodigo(false);
    }
  };

  if (!isOpen || !solicitud) return null;

  const radicadoStr = buildRadicado(solicitud);
  const handleField = (name, value) => {
    setFormData((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'codigo') next.placa = value;
      if (name === 'placa' && seccionDestino === 'mobiliario') next.codigo = value;
      if (name === 'disponible') next.cantidad = value;
      if (name === 'cantidad') next.disponible = value;
      return next;
    });
  };

  const handleConfirmarIngreso = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (paso < 2) return;
    setErrorMsg('');

    if (seccionMeta.supportsSumar && modoConsumible === 'sumar') {
      if (!existingItemId) {
        const msg = 'Selecciona el ítem existente al que deseas sumar el stock.';
        setErrorMsg(msg);
        showError('Validación', msg);
        return;
      }
      if (!formData.disponible || Number(formData.disponible) < 1) {
        const msg = 'La cantidad a sumar debe ser al menos 1.';
        setErrorMsg(msg);
        showError('Validación', msg);
        return;
      }
    } else if (seccionDestino === 'activos' || seccionDestino === 'equipos_electronica') {
      if (!String(formData.placa || '').trim() || !String(formData.nombre || '').trim()) {
        const msg = 'La placa institucional y el nombre del equipo son obligatorios.';
        setErrorMsg(msg);
        showError('Validación', msg);
        return;
      }
    } else if (seccionDestino === 'mobiliario') {
      if (!String(formData.codigo || formData.placa || '').trim() || !String(formData.nombre || '').trim()) {
        const msg = 'El código MOB-XXXX y el nombre del mobiliario son obligatorios.';
        setErrorMsg(msg);
        showError('Validación', msg);
        return;
      }
    } else {
      if (!String(formData.id || '').trim() || !String(formData.material || '').trim()) {
        const msg = 'El código del ítem y el nombre del material son obligatorios.';
        setErrorMsg(msg);
        showError('Validación', msg);
        return;
      }
    }

    const targetId = getCleanSolicitudId(solicitud);
    if (!targetId) {
      const msg = 'Identificador inválido de solicitud de compra.';
      setErrorMsg(msg);
      showError('Error', msg);
      return;
    }

    const remainingAfterThis = itemsList.filter((it, idx) => idx !== itemIndex && !it?.ingresado_inventario);
    const markCompleted = remainingAfterThis.length === 0;

    setSubmitting(true);
    try {
      const payload = {
        tabla_destino: seccionMeta.tabla,
        modo_consumible: seccionMeta.supportsSumar ? modoConsumible : 'nuevo',
        existing_item_id: seccionMeta.supportsSumar && modoConsumible === 'sumar' ? existingItemId : null,
        item_index: itemIndex,
        mark_completed: markCompleted,
        sede: formData.sede || solicitud.sede_destino || solicitud.sede || 'Medellín',
        registro: {
          ...formData,
          material: formData.material_fabricacion || formData.material,
        },
      };

      // Para consumibles / papelería nuevos, preservar formData.material como nombre del material
      if (seccionDestino === 'consumibles' || seccionDestino === 'papeleria') {
        payload.registro.material = formData.material;
      } else if (seccionDestino === 'mobiliario') {
        payload.registro.material = formData.material_fabricacion || 'Madera / MDF';
      }

      const resp = await inventoryApi.ingresarCompraInventario(targetId, payload);

      // Notificar globalmente al módulo Inventario (y App) para refresco inmediato sin F5
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('siga:inventario_actualizado', {
            detail: {
              tabla_destino: seccionMeta.tabla,
              tab: seccionMeta.tabSlug,
              item: resp.item,
              codigo: resp.codigo_asignado,
              solicitud: resp.data,
            },
          })
        );
      }

      if (typeof onItemIngresado === 'function') {
        await onItemIngresado({
          solicitudActualizada: resp.data,
          itemGuardado: resp.item,
          tablaDestino: seccionMeta.tabla,
          tabSlug: seccionMeta.tabSlug,
          codigoAsignado: resp.codigo_asignado,
          markCompleted,
        });
      }

      showSuccess(
        markCompleted ? 'Ingreso a Inventario Confirmado' : `Ítem ${itemIndex + 1} Ingresado`,
        `Se registró "${formData.nombre || formData.material}" (${resp.codigo_asignado || ''}) en ${seccionMeta.titulo}.`
      );

      if (!markCompleted) {
        const nextPendingIdx = itemsList.findIndex((it, idx) => idx !== itemIndex && !it?.ingresado_inventario);
        if (nextPendingIdx >= 0) {
          setItemIndex(nextPendingIdx);
          setPaso(1);
          return;
        }
      }

      onClose();
    } catch (err) {
      const msg = err?.message || 'No se pudo completar el ingreso al inventario.';
      setErrorMsg(msg);
      showError('Error al ingresar a inventario', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedExistingItem = existingListForSection.find(
    (it) => String(it.id || it.codigo) === String(existingItemId)
  );

  const inputStyle = {
    width: '100%',
    padding: '8px 11px',
    borderRadius: '10px',
    border: '1.5px solid var(--line, #cbd5e1)',
    backgroundColor: 'var(--bg, #ffffff)',
    color: 'var(--text, #0f172a)',
    fontFamily: "'Poppins', sans-serif",
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '12px',
    fontWeight: 700,
    color: 'var(--text-h, #013a52)',
    marginBottom: '5px',
  };

  return createPortal(
    <div
      onClick={() => !submitting && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10020,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'rgba(1, 58, 82, 0.72)',
        backdropFilter: 'blur(5px)',
        fontFamily: "'Poppins', sans-serif",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '860px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'var(--surface, #ffffff)',
          borderRadius: '20px',
          boxShadow: '0 25px 50px -12px rgba(1, 58, 82, 0.45)',
          border: `1.5px solid ${paso === 2 ? seccionMeta.accentBorder : 'var(--line, #e2e8f0)'}`,
          overflow: 'hidden',
          fontFamily: "'Poppins', sans-serif",
        }}
      >
        {/* HEADER FIJO */}
        <div
          className="visorth-modal-header"
          style={{
            padding: '16px 22px',
            background: 'linear-gradient(135deg, #7B2CBF 0%, #5A189A 100%)',
            color: '#ffffff',
            borderBottom: '2px solid rgba(171, 208, 55, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '11px',
                backgroundColor: paso === 2 ? seccionMeta.accentBorder : '#abd037',
                color: '#013a52',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {paso === 2 ? <seccionMeta.Icon size={21} strokeWidth={2.3} /> : <PackagePlus size={21} strokeWidth={2.3} />}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    color: '#ffffff',
                  }}
                >
                  Paso {paso} de 2
                </span>
                {itemsList.length > 1 && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: '#abd037',
                      color: '#013a52',
                    }}
                  >
                    Ítem {itemIndex + 1} de {itemsList.length}
                  </span>
                )}
                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: '#ffffff' }}>
                  {paso === 1
                    ? 'Ingresar Compra al Inventario Oficial'
                    : `Registrar en ${seccionMeta.titulo}`}
                </h3>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
                {radicadoStr} · {currentItem.nombre || currentItem.nombre_sugerido || solicitud.nombre_producto}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              color: '#ffffff',
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              cursor: submitting ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
            title="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {/* RESUMEN DE COMPRA COMPACTO */}
        <div
          style={{
            padding: '10px 22px',
            backgroundColor: 'var(--surface-2, #f8fafc)',
            borderBottom: '1px solid var(--line, #e2e8f0)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '14px',
            fontSize: '12px',
            color: 'var(--text-dim, #475569)',
            flexShrink: 0,
          }}
        >
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Radicado:</strong> {radicadoStr}
          </span>
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Cantidad:</strong>{' '}
            {Number(currentItem.cantidad_aprobada ?? currentItem.cantidad_solicitada ?? currentItem.cantidad ?? solicitud.cantidad) || 1} uds
          </span>
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Proveedor:</strong> {solicitud.proveedor || 'No especificado'}
          </span>
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Factura/Orden:</strong> {solicitud.numero_factura_orden || 'N/A'}
          </span>
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Sede:</strong> {solicitud.sede_destino || solicitud.sede || 'Medellín'}
          </span>
          <span>
            <strong style={{ color: 'var(--text-h, #013a52)' }}>Proyecto STEAM:</strong>{' '}
            {solicitud.proyecto_steam || solicitud.proyecto_steam_id || 'Robótica'}
          </span>
        </div>

        {/* CUERPO SCROLLEABLE */}
        {paso === 1 ? (
          <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {itemsList.length > 1 && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--line, #e2e8f0)',
                  backgroundColor: 'var(--surface-2, #f8fafc)',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-h, #013a52)', marginBottom: '8px' }}>
                  Ítems incluidos en esta orden de compra ({itemsList.filter((it) => it.ingresado_inventario).length}/{itemsList.length} ingresados):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {itemsList.map((it, idx) => {
                    const yaIngresado = Boolean(it?.ingresado_inventario);
                    const activo = idx === itemIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={yaIngresado}
                        onClick={() => setItemIndex(idx)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: yaIngresado ? 'default' : 'pointer',
                          border: activo
                            ? '2px solid #013a52'
                            : '1px solid var(--line, #cbd5e1)',
                          backgroundColor: yaIngresado
                            ? 'rgba(22, 163, 74, 0.14)'
                            : activo
                            ? '#abd037'
                            : 'var(--surface, #ffffff)',
                          color: yaIngresado ? '#15803d' : '#013a52',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        {yaIngresado && <CheckCircle2 size={14} />}
                        <span>
                          {idx + 1}. {it.nombre || it.nombre_sugerido || 'Ítem'} (x{Number(it.cantidad_aprobada ?? it.cantidad_solicitada ?? 1)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h4 style={{ margin: '0 0 4px 0', fontSize: '14px', fontWeight: 700, color: 'var(--text-h, #013a52)' }}>
                Selecciona la sección oficial del Inventario destino
              </h4>
              <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--text-dim, #64748b)' }}>
                Pre-seleccionamos la sección sugerida en la solicitud. Puedes confirmarla o elegir otra categoría antes de llenar la ficha técnica.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '12px',
              }}
            >
              {SECCIONES_INVENTARIO.map((sec) => {
                const selected = seccionDestino === sec.id;
                const Icon = sec.Icon;
                const sugerida = detectarSeccionSugerida(solicitud, currentItem) === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setSeccionDestino(sec.id);
                      setModoConsumible('nuevo');
                      setExistingItemId('');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '14px',
                      borderRadius: '14px',
                      border: selected ? `2px solid ${sec.accent}` : '1.5px solid var(--line, #e2e8f0)',
                      backgroundColor: selected ? sec.badgeBg : 'var(--surface, #ffffff)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      boxShadow: selected ? `0 6px 16px -4px ${sec.accent}33` : 'none',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span
                        style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '10px',
                          backgroundColor: sec.accent,
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon size={18} />
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {sugerida && (
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              backgroundColor: '#abd037',
                              color: '#013a52',
                            }}
                          >
                            Sugerida
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--surface-2, #f1f5f9)',
                            color: 'var(--text-dim, #475569)',
                          }}
                        >
                          {sec.codigoEjemplo}
                        </span>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-h, #013a52)' }}>
                        {sec.titulo}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-dim, #64748b)', marginTop: '2px', lineHeight: 1.35 }}>
                        {sec.subtitulo}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Opción Crear nuevo vs Sumar stock para Consumibles / Papelería */}
            {seccionMeta.supportsSumar && (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '14px',
                  border: `1.5px solid ${seccionMeta.accentBorder}`,
                  backgroundColor: 'var(--surface-2, #f8fafc)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-h, #013a52)' }}>
                  ¿Cómo deseas registrar este ingreso en {seccionMeta.titulo}?
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setModoConsumible('nuevo')}
                    style={{
                      flex: '1 1 220px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: modoConsumible === 'nuevo' ? `2px solid ${seccionMeta.accent}` : '1px solid var(--line, #cbd5e1)',
                      backgroundColor: modoConsumible === 'nuevo' ? seccionMeta.badgeBg : 'var(--surface, #ffffff)',
                      color: 'var(--text-h, #013a52)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <PlusCircle size={16} />
                    <span>Crear nuevo ítem ({seccionMeta.codigoEjemplo})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModoConsumible('sumar')}
                    style={{
                      flex: '1 1 220px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      border: modoConsumible === 'sumar' ? `2px solid ${seccionMeta.accent}` : '1px solid var(--line, #cbd5e1)',
                      backgroundColor: modoConsumible === 'sumar' ? seccionMeta.badgeBg : 'var(--surface, #ffffff)',
                      color: 'var(--text-h, #013a52)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <RefreshCw size={16} />
                    <span>Sumar stock a un ítem existente</span>
                  </button>
                </div>

                {modoConsumible === 'sumar' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      type="text"
                      value={existingFilter}
                      onChange={(e) => setExistingFilter(e.target.value)}
                      placeholder="Buscar ítem existente por código o nombre..."
                      style={inputStyle}
                    />
                    <select
                      value={existingItemId}
                      onChange={(e) => setExistingItemId(e.target.value)}
                      style={inputStyle}
                      disabled={loadingCatalogs}
                    >
                      <option value="">
                        {loadingCatalogs
                          ? 'Cargando catálogo...'
                          : `-- Selecciona un ítem de ${seccionMeta.titulo} (${filteredExistingList.length}) --`}
                      </option>
                      {filteredExistingList.map((it) => (
                        <option key={it.id} value={it.id}>
                          [{it.id}] {it.material || it.nombre || it.name} — Stock actual: {Number(it.disponible ?? it.quantity) || 0}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#dc2626',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <AlertCircle size={16} />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>
        ) : (
          <form
            id="form-ingresar-compra-paso2"
            onSubmit={handleConfirmarIngreso}
            style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
          >
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {errorMsg && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: '#dc2626',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* MODO SUMAR STOCK EXISTENTE */}
              {seccionMeta.supportsSumar && modoConsumible === 'sumar' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div
                    style={{
                      padding: '14px 16px',
                      borderRadius: '12px',
                      backgroundColor: seccionMeta.badgeBg,
                      border: `1.5px solid ${seccionMeta.accentBorder}`,
                    }}
                  >
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: seccionMeta.badgeText }}>
                      ÍTEM SELECCIONADO PARA INCREMENTO DE STOCK
                    </div>
                    <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-h, #013a52)', marginTop: '4px' }}>
                      [{selectedExistingItem?.id || existingItemId}] {selectedExistingItem?.material || selectedExistingItem?.nombre || 'Ítem'}
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-dim, #475569)', marginTop: '4px' }}>
                      Stock actual: <strong>{Number(selectedExistingItem?.disponible ?? 0)}</strong> → Nuevo stock proyectado:{' '}
                      <strong style={{ color: '#16a34a' }}>
                        {Number(selectedExistingItem?.disponible ?? 0) + (Number(formData.disponible) || 0)}
                      </strong>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Cantidad a sumar *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.disponible ?? 1}
                        onChange={(e) => handleField('disponible', Math.max(1, Number(e.target.value) || 1))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Sede</label>
                      <select value={formData.sede || 'Medellín'} onChange={(e) => handleField('sede', e.target.value)} style={inputStyle}>
                        {sedesOpciones.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>Observaciones del ingreso</label>
                    <textarea
                      rows={2}
                      value={formData.observaciones || ''}
                      onChange={(e) => handleField('observaciones', e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                </div>
              ) : null}

              {/* FORMULARIO ACTIVOS TECNOLÓGICOS */}
              {seccionDestino === 'activos' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Placa Institucional * {loadingCodigo ? '(Calculando...)' : ''}</label>
                      <input
                        type="text"
                        required
                        value={formData.placa || ''}
                        onChange={(e) => handleField('placa', e.target.value.toUpperCase())}
                        placeholder="Ej. ACT-FMO-015"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Nombre del equipo *</label>
                      <input
                        type="text"
                        required
                        value={formData.nombre || ''}
                        onChange={(e) => handleField('nombre', e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Categoría</label>
                      <select value={formData.categoria || 'Portátiles'} onChange={(e) => handleField('categoria', e.target.value)} style={inputStyle}>
                        {CATEGORIAS_ACTIVOS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Cantidad</label>
                      <input
                        type="number"
                        min="1"
                        value={formData.cantidad ?? 1}
                        onChange={(e) => handleField('cantidad', Math.max(1, Number(e.target.value) || 1))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Marca</label>
                      <input type="text" value={formData.marca || ''} onChange={(e) => handleField('marca', e.target.value)} placeholder="Ej. Lenovo, HP, Dell..." style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Modelo</label>
                      <input type="text" value={formData.modelo || ''} onChange={(e) => handleField('modelo', e.target.value)} placeholder="Ej. ThinkPad T14" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Serial (S/N)</label>
                      <input type="text" value={formData.serial || ''} onChange={(e) => handleField('serial', e.target.value)} placeholder="Opcional" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Estado inicial *</label>
                      <select value={formData.estado || 'Disponible'} onChange={(e) => handleField('estado', e.target.value)} style={inputStyle}>
                        <option value="Disponible">Disponible</option>
                        <option value="En campo / Prestado">En campo / Prestado</option>
                        <option value="En mantenimiento">En mantenimiento</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Sede oficial *</label>
                      <select value={formData.sede || 'Medellín'} onChange={(e) => handleField('sede', e.target.value)} style={inputStyle}>
                        {sedesOpciones.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Ubicación o estante</label>
                      <input type="text" value={formData.ubicacion_estante || ''} onChange={(e) => handleField('ubicacion_estante', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <ProgramAreaSelect
                        label="Programa / Proyecto STEAM"
                        value={formData.area_asignada || 'Nuevas Tecnologías'}
                        defaultProgram="tecnologia"
                        showPreview={false}
                        onChange={(e) => handleField('area_asignada', e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Fecha de compra o adquisición</label>
                      <input type="date" value={formData.fecha_adquisicion || ''} onChange={(e) => handleField('fecha_adquisicion', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Valor facturado (COP)</label>
                      <input type="number" min="0" value={formData.valor_estimado ?? ''} onChange={(e) => handleField('valor_estimado', e.target.value)} style={inputStyle} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '22px' }}>
                      <input
                        id="chk-contab-activos"
                        type="checkbox"
                        checked={Boolean(formData.en_contabilidad)}
                        onChange={(e) => handleField('en_contabilidad', e.target.checked)}
                      />
                      <label htmlFor="chk-contab-activos" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text, #0f172a)', cursor: 'pointer' }}>
                        Registrado en contabilidad institucional
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Observaciones (incluye proveedor y factura)</label>
                    <textarea rows={2} value={formData.observaciones || ''} onChange={(e) => handleField('observaciones', e.target.value)} style={inputStyle} />
                  </div>
                </div>
              )}

              {/* FORMULARIO EQUIPOS DE ELECTRÓNICA */}
              {seccionDestino === 'equipos_electronica' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Placa / Consecutivo * {loadingCodigo ? '(Calculando...)' : ''}</label>
                      <input
                        type="text"
                        required
                        value={formData.placa || ''}
                        onChange={(e) => handleField('placa', e.target.value.toUpperCase())}
                        placeholder="Ej. ELE-FMO-008"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Nombre del equipo de electrónica *</label>
                      <input
                        type="text"
                        required
                        value={formData.nombre || ''}
                        onChange={(e) => handleField('nombre', e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Subcategoría *</label>
                      <select value={formData.subcategoria || 'Instrumentación'} onChange={(e) => handleField('subcategoria', e.target.value)} style={inputStyle}>
                        {SUBCATEGORIAS_ELECTRONICA.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Cantidad *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.cantidad ?? 1}
                        onChange={(e) => handleField('cantidad', Math.max(1, Number(e.target.value) || 1))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Marca</label>
                      <input type="text" value={formData.marca || ''} onChange={(e) => handleField('marca', e.target.value)} placeholder="Ej. Uni-T, Arduino, Hantek..." style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Modelo</label>
                      <input type="text" value={formData.modelo || ''} onChange={(e) => handleField('modelo', e.target.value)} placeholder="Ej. UT61E+" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Serial (S/N)</label>
                      <input type="text" value={formData.serial || ''} onChange={(e) => handleField('serial', e.target.value)} placeholder="Serial del fabricante" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Condición física</label>
                      <select value={formData.condicion || 'Excelente / Nuevo'} onChange={(e) => handleField('condicion', e.target.value)} style={inputStyle}>
                        <option value="Excelente / Nuevo">Excelente / Nuevo</option>
                        <option value="Bueno">Bueno</option>
                        <option value="Regular">Regular</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Estado inicial *</label>
                      <select value={formData.estado || 'Disponible'} onChange={(e) => handleField('estado', e.target.value)} style={inputStyle}>
                        <option value="Disponible">Disponible</option>
                        <option value="En Préstamo">En Préstamo</option>
                        <option value="En Mantenimiento">En Mantenimiento</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Sede oficial *</label>
                      <select value={formData.sede || 'Medellín'} onChange={(e) => handleField('sede', e.target.value)} style={inputStyle}>
                        {sedesOpciones.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Ubicación, laboratorio o gaveta</label>
                      <input type="text" value={formData.ubicacion || ''} onChange={(e) => handleField('ubicacion', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <ProgramAreaSelect
                        label="Programa / Proyecto STEAM"
                        value={formData.area_asignada || 'Robótica'}
                        defaultProgram="robotica"
                        showPreview={false}
                        onChange={(e) => handleField('area_asignada', e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Fecha de adquisición</label>
                      <input type="date" value={formData.fecha_adquisicion || ''} onChange={(e) => handleField('fecha_adquisicion', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Valor estimado o facturado (COP)</label>
                      <input type="number" min="0" value={formData.valor_estimado ?? ''} onChange={(e) => handleField('valor_estimado', e.target.value)} style={inputStyle} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Observaciones</label>
                    <textarea rows={2} value={formData.observaciones || ''} onChange={(e) => handleField('observaciones', e.target.value)} style={inputStyle} />
                  </div>
                </div>
              )}

              {/* FORMULARIO CONSUMIBLES DE ROBÓTICA / PAPELERÍA (MODO NUEVO) */}
              {(seccionDestino === 'consumibles' || seccionDestino === 'papeleria') && modoConsumible === 'nuevo' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>
                        Código del Ítem * ({seccionDestino === 'papeleria' ? 'PapeXXXX' : 'RobXXXX'}) {loadingCodigo ? '(Calculando...)' : ''}
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.id || ''}
                        onChange={(e) => handleField('id', e.target.value)}
                        placeholder={seccionDestino === 'papeleria' ? 'Ej. Pape2015' : 'Ej. Rob0145'}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Nombre del material o insumo *</label>
                      <input
                        type="text"
                        required
                        value={formData.material || ''}
                        onChange={(e) => handleField('material', e.target.value)}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>{seccionDestino === 'papeleria' ? 'Categoría' : 'Subcategoría / Tipo *'}</label>
                      {seccionDestino === 'papeleria' ? (
                        <input type="text" readOnly value="Papelería" style={{ ...inputStyle, opacity: 0.85 }} />
                      ) : (
                        <select value={formData.categoria || 'Componentes Electrónicos'} onChange={(e) => handleField('categoria', e.target.value)} style={inputStyle}>
                          {SUBCATEGORIAS_CONSUMIBLES_ROBOTICA.map((sub) => (
                            <option key={sub} value={sub}>{sub}</option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div>
                      <label style={labelStyle}>Cantidad inicial *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.disponible ?? 1}
                        onChange={(e) => handleField('disponible', Math.max(1, Number(e.target.value) || 1))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Stock mínimo de alerta *</label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={formData.minimo ?? (seccionDestino === 'papeleria' ? 3 : 5)}
                        onChange={(e) => handleField('minimo', Math.max(0, Number(e.target.value) || 0))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Sede oficial *</label>
                      <select value={formData.sede || 'Medellín'} onChange={(e) => handleField('sede', e.target.value)} style={inputStyle}>
                        {sedesOpciones.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Estante, caja o gaveta</label>
                      <input type="text" value={formData.ubicacion_estante || ''} onChange={(e) => handleField('ubicacion_estante', e.target.value)} placeholder="Ej. Caja Rimax 12" style={inputStyle} />
                    </div>
                    <div>
                      <ProgramAreaSelect
                        label="Programa / Proyecto STEAM"
                        value={formData.area_asignada || (seccionDestino === 'papeleria' ? 'TeachLabs' : 'Robótica')}
                        defaultProgram={seccionDestino === 'papeleria' ? 'teachlabs' : 'robotica'}
                        showPreview={false}
                        onChange={(e) => {
                          handleField('area_asignada', e.target.value);
                          handleField('area', e.target.value);
                        }}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Valor de compra (COP)</label>
                      <input type="number" min="0" value={formData.valor_compra ?? ''} onChange={(e) => handleField('valor_compra', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Fecha de compra</label>
                      <input type="date" value={formData.fecha_compra || ''} onChange={(e) => handleField('fecha_compra', e.target.value)} style={inputStyle} />
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Observaciones y referencia de compra</label>
                    <textarea rows={2} value={formData.observaciones || ''} onChange={(e) => handleField('observaciones', e.target.value)} style={inputStyle} />
                  </div>
                </div>
              )}

              {/* FORMULARIO MOBILIARIO Y ENSERES */}
              {seccionDestino === 'mobiliario' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Código / Placa * (MOB-XXXX) {loadingCodigo ? '(Calculando...)' : ''}</label>
                      <input
                        type="text"
                        required
                        value={formData.codigo || formData.placa || ''}
                        onChange={(e) => handleField('codigo', e.target.value.toUpperCase())}
                        placeholder="Ej. MOB-0045"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Nombre del mueble o enser *</label>
                      <input type="text" required value={formData.nombre || ''} onChange={(e) => handleField('nombre', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Categoría *</label>
                      <select value={formData.subcategoria || 'Mesas y Escritorios'} onChange={(e) => handleField('subcategoria', e.target.value)} style={inputStyle}>
                        {CATEGORIAS_MOBILIARIO.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Cantidad *</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.disponible ?? 1}
                        onChange={(e) => handleField('disponible', Math.max(1, Number(e.target.value) || 1))}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Material de fabricación</label>
                      <select value={formData.material_fabricacion || 'Madera / MDF'} onChange={(e) => handleField('material_fabricacion', e.target.value)} style={inputStyle}>
                        {MATERIALES_MOBILIARIO.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Color</label>
                      <input type="text" value={formData.color || ''} onChange={(e) => handleField('color', e.target.value)} placeholder="Ej. Blanco, Roble..." style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Dimensiones</label>
                      <input type="text" value={formData.dimensiones || ''} onChange={(e) => handleField('dimensiones', e.target.value)} placeholder="Ej. 120x60x75 cm" style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Sede oficial *</label>
                      <select value={formData.sede || 'Medellín'} onChange={(e) => handleField('sede', e.target.value)} style={inputStyle}>
                        {sedesOpciones.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Espacio o ubicación específica</label>
                      <input type="text" value={formData.ubicacion || ''} onChange={(e) => handleField('ubicacion', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Proveedor</label>
                      <input type="text" value={formData.proveedor || ''} onChange={(e) => handleField('proveedor', e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>Fecha de adquisición</label>
                      <input type="date" value={formData.fecha_adquisicion || ''} onChange={(e) => handleField('fecha_adquisicion', e.target.value)} style={inputStyle} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '22px' }}>
                      <input
                        id="chk-contab-mob"
                        type="checkbox"
                        checked={Boolean(formData.en_contabilidad)}
                        onChange={(e) => handleField('en_contabilidad', e.target.checked)}
                      />
                      <label htmlFor="chk-contab-mob" style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text, #0f172a)', cursor: 'pointer' }}>
                        Registrado en contabilidad institucional
                      </label>
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Observaciones</label>
                    <textarea rows={2} value={formData.observaciones || ''} onChange={(e) => handleField('observaciones', e.target.value)} style={inputStyle} />
                  </div>
                </div>
              )}
            </div>
          </form>
        )}

        {/* FOOTER FIJO */}
        <div
          style={{
            padding: '14px 22px',
            borderTop: '1px solid var(--line, #e2e8f0)',
            backgroundColor: 'var(--surface-2, #f8fafc)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1.5px solid var(--line, #cbd5e1)',
                backgroundColor: 'transparent',
                color: 'var(--text-dim, #475569)',
                fontSize: '13px',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              Cancelar
            </button>

            {paso === 2 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg('');
                  setPaso(1);
                }}
                style={{
                  padding: '9px 16px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--line, #cbd5e1)',
                  backgroundColor: 'var(--surface, #ffffff)',
                  color: 'var(--text-h, #013a52)',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <ArrowLeft size={15} />
                <span>Cambiar sección</span>
              </button>
            )}
          </div>

          {paso === 1 ? (
            <button
              key="btn-next-step"
              type="button"
              onClick={prepararFormularioPaso2}
              style={{
                padding: '9px 20px',
                borderRadius: '11px',
                border: 'none',
                backgroundColor: '#abd037',
                color: '#013a52',
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 12px rgba(171, 208, 55, 0.35)',
              }}
            >
              <span>Continuar</span>
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              key="btn-submit-form"
              type="submit"
              form="form-ingresar-compra-paso2"
              disabled={submitting}
              style={{
                padding: '9px 20px',
                borderRadius: '11px',
                border: 'none',
                backgroundColor: seccionDestino === 'papeleria' ? '#7C3AED' : seccionDestino === 'mobiliario' ? '#16a34a' : '#abd037',
                color: seccionDestino === 'papeleria' || seccionDestino === 'mobiliario' ? '#ffffff' : '#013a52',
                fontSize: '13px',
                fontWeight: 800,
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                opacity: submitting ? 0.8 : 1,
                boxShadow: '0 4px 12px rgba(1, 58, 82, 0.25)',
              }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              <span>{submitting ? 'Ingresando al inventario...' : 'Confirmar e Ingresar al Inventario'}</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
