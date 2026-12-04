import ProgramBadgeIcon from '../components/common/ProgramBadgeIcon';
import VisorthHeroBanner from '../components/common/VisorthHeroBanner';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ShoppingCart,
  Laptop,
  Package,
  ClipboardList,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  User,
  Eye,
  QrCode,
  MapPin,
  Tag,
  Layers,
  PackagePlus,
  Box,
  Hourglass,
  XCircle,
  Info,
  Cpu,
  LayoutGrid,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { subscribeComprasRealtime } from '../services/comprasRealtimeService';
import { fmtDate, formatearFechaSegura, today, SEDES, PROYECTOS } from '../services/mockData';
import { normalizeProyectoNombre } from '../constants/proyectos';
import { supabase } from '../services/supabase';
import inventoryApi from '../services/inventoryApi';
import ModalDetalleActivo from '../components/modals/ModalDetalleActivo';
import ModalQR from '../components/modals/ModalQR';
import ModalSolicitudMaterial from '../components/modals/ModalSolicitudMaterial';
import TableLoader from '../components/common/TableLoader';
import TablePagination from '../components/common/TablePagination';

// Normalizadores visuales institucionales
const formatSede = (sede) => {
  if (!sede) return 'Medellín';
  const s = sede.toLowerCase();
  if (s.includes('medell')) return 'Medellín';
  if (s.includes('carmen')) return 'Carmen de Viboral';
  if (s.includes('santa fe') || s.includes('santaf')) return 'Santa Fe';
  return sede;
};

const formatFechaCompacta = (d) => {
  if (!d || d === '—') return '—';
  try {
    const clean = String(d).split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  } catch (e) {}
  return d;
};

const normalizeTextMatch = (val) =>
  String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const formatRadicadoCorto = (id, radicado) => {
  if (radicado && String(radicado).trim()) return String(radicado).trim().toUpperCase();
  if (!id) return '';
  const clean = String(id).replace(/^#|^SC-|^SOL-/i, '').replace(/-/g, '').trim();
  return clean ? `SC-${clean.slice(0, 8).toUpperCase()}` : '';
};

const esCompraSolicitud = (solicitud) => {
  if (!solicitud) return false;
  const tipo = String(solicitud.tipo_solicitud || solicitud.tipo || solicitud.tipoSolicitud || '').toUpperCase().trim();
  const items = (Array.isArray(solicitud.items_solicitud) && solicitud.items_solicitud.length > 0)
    ? solicitud.items_solicitud
    : (Array.isArray(solicitud.items) && solicitud.items.length > 0 ? solicitud.items : []);

  return Boolean(
    solicitud.is_solicitud_compra ||
    tipo === 'SUGERENCIA_COMPRA' ||
    tipo === 'COMPRA' ||
    tipo.includes('COMPRA') ||
    items.some((i) => i.categoria_sugerida || i.url_compra || i.nombre_sugerido || String(i.tipo_item || '').toLowerCase() === 'compra') ||
    (solicitud.motivo && (
      solicitud.motivo.toLowerCase().includes('compra') ||
      solicitud.motivo.toLowerCase().includes('batería') ||
      solicitud.motivo.toLowerCase().includes('bateria') ||
      solicitud.motivo.toLowerCase().includes('lipo')
    ))
  );
};

const normalizeCompraParaPanel = (sc) => {
  if (!sc) return null;
  const rawItems = Array.isArray(sc.items_solicitud) && sc.items_solicitud.length > 0
    ? sc.items_solicitud
    : (Array.isArray(sc.items) && sc.items.length > 0 ? sc.items : null);

  let itemsList = [];
  if (rawItems) {
    itemsList = rawItems.map((it, idx) => ({
      ...it,
      id: it.id || `${sc.id}-${idx}`,
      tipo_item: 'compra',
      nombre: it.nombre || it.nombre_sugerido || it.nombre_item || sc.nombre_producto || 'Producto sugerido',
      nombre_item: it.nombre_item || it.nombre_sugerido || it.nombre || sc.nombre_producto || 'Producto sugerido',
      nombre_sugerido: it.nombre_sugerido || it.nombre || it.nombre_item || sc.nombre_producto || 'Producto sugerido',
      cantidad: Number(it.cantidad_solicitada ?? it.cantidad ?? sc.cantidad_solicitada ?? sc.cantidad) || 1,
      cantidad_solicitada: Number(it.cantidad_solicitada ?? it.cantidad ?? sc.cantidad_solicitada ?? sc.cantidad) || 1,
      categoria_sugerida: it.categoria_sugerida || it.categoria_destino || sc.categoria_destino || 'consumibles',
      url_compra: it.url_compra || sc.url_compra || '',
    }));
  } else {
    const cant = Number(sc.cantidad_solicitada ?? sc.cantidad) || 1;
    itemsList = [{
      id: sc.id,
      solicitud_id: sc.id,
      tipo_item: 'compra',
      nombre: sc.nombre_producto || sc.justificacion || 'Producto sugerido',
      nombre_item: sc.nombre_producto || sc.justificacion || 'Producto sugerido',
      nombre_sugerido: sc.nombre_producto || sc.justificacion || 'Producto sugerido',
      cantidad: cant,
      cantidad_solicitada: cant,
      categoria_sugerida: sc.categoria_destino || sc.categoria || 'consumibles',
      url_compra: sc.url_compra || '',
    }];
  }

  const fechaCreacion = sc.creado_en || sc.created_at || sc.fecha_radicado || '';
  const fechaReq = sc.fecha_requerida || sc.fecha_devolucion_estimada || null;
  const justif = sc.justificacion || sc.motivo || 'Sugerencia de compra institucional';

  return {
    ...sc,
    id: sc.id,
    radicado: formatRadicadoCorto(sc.id, sc.radicado),
    is_solicitud_compra: true,
    tipo: 'SUGERENCIA_COMPRA',
    tipo_solicitud: 'SUGERENCIA_COMPRA',
    sede: sc.sede || sc.sede_destino || 'Medellín',
    proyecto_steam: sc.proyecto_steam || sc.proyecto_steam_id || sc.proyecto || '',
    motivo: justif,
    justificacion: justif,
    observaciones_coordinador: sc.observaciones_coordinador || null,
    observaciones_admin: sc.observaciones_admin || null,
    fecha_requerida: fechaReq,
    fecha_devolucion_estimada: fechaReq,
    creado_en: fechaCreacion,
    created_at: fechaCreacion,
    fecha_radicado: fechaCreacion ? String(fechaCreacion).slice(0, 10) : '',
    estado: sc.estado || 'Pendiente',
    items: itemsList,
    items_solicitud: itemsList,
  };
};

const renderTipoSolicitud = (solicitud) => {
  const tipo = String(solicitud.tipo_solicitud || solicitud.tipo || solicitud.tipoSolicitud || '').toUpperCase();
  const items = (Array.isArray(solicitud.items_solicitud) && solicitud.items_solicitud.length > 0)
    ? solicitud.items_solicitud
    : (Array.isArray(solicitud.items) && solicitud.items.length > 0 ? solicitud.items : []);

  if (esCompraSolicitud(solicitud)) {
    const rawCategories = [
      solicitud.categoria_destino,
      solicitud.categoria,
      ...items.map((i) => i.categoria_destino || i.categoria_sugerida || i.categoria),
    ]
      .filter(Boolean)
      .map((c) => String(c).toLowerCase().trim());

    const nombresItems = [
      solicitud.nombre_producto,
      ...items.map((it) => it.nombre_item || it.nombre_sugerido || it.nombre),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const textoCompleto = `${nombresItems} ${solicitud.motivo || ''} ${solicitud.justificacion || ''}`.toLowerCase();

    const esElectronica =
      rawCategories.some((c) => c.includes('electron') || c.includes('electrónica')) ||
      (!rawCategories.some((c) => c.includes('papel')) && (
        textoCompleto.includes('electron') ||
        textoCompleto.includes('circuito') ||
        textoCompleto.includes('arduino') ||
        textoCompleto.includes('sensor') ||
        textoCompleto.includes('cautin') ||
        textoCompleto.includes('multimetro') ||
        textoCompleto.includes('servomotor') ||
        textoCompleto.includes('protoboard')
      ));

    const esPapeleria = !esElectronica && (
      rawCategories.some((c) => c.includes('papel') || c.includes('papelería')) ||
      textoCompleto.includes('papel') ||
      textoCompleto.includes('resma') ||
      textoCompleto.includes('cuaderno') ||
      textoCompleto.includes('cartulina') ||
      textoCompleto.includes('marcador') ||
      textoCompleto.includes('tijera') ||
      textoCompleto.includes('pegante') ||
      textoCompleto.includes('lapicero') ||
      textoCompleto.includes('fomi') ||
      textoCompleto.includes('vinilo')
    );

    const programBadge = esElectronica ? 'tecnologia' : (esPapeleria ? 'teachlabs' : 'robotica');
    return <ProgramBadgeIcon program={programBadge} variant="badge" label="🛒 Sugerencia de Compra" />;
  }

  if (tipo.includes('CONSUMIBLE')) {
    return <ProgramBadgeIcon program="robotica" variant="badge" label="📦 Consumibles Robótica" />;
  }

  return <ProgramBadgeIcon program="tecnologia" variant="badge" label="💻 Equipo Retornable" />;
};



export default function MiPanelUsuarioView({
  items = [],
  movements = [],
  sedes: propSedes,
  proyectos: propProyectos,
  onRefresh,
}) {
  const { currentUser } = useAuth();
  const { showSuccess, showError, showInfo } = useToast();
  const [activeTab, setActiveTab] = useState('equipos'); // 'equipos' | 'consumibles' | 'solicitudes'

  // Modal para ver detalle completo de activo (solo lectura)
  const [modalDetalleOpen, setModalDetalleOpen] = useState(false);
  const [activoSeleccionado, setActivoSeleccionado] = useState(null);

  // Modal para ver código QR
  const [modalQROpen, setModalQROpen] = useState(false);
  const [itemParaQR, setItemParaQR] = useState(null);

  // Modal para solicitar nuevo equipo o material
  const [modalSolicitudOpen, setModalSolicitudOpen] = useState(false);

  // Sedes y Proyectos dinámicos
  const sedesList = useMemo(() => {
    return Array.isArray(propSedes) && propSedes.length > 0 ? propSedes : SEDES;
  }, [propSedes]);

  const proyectosList = useMemo(() => {
    return Array.isArray(propProyectos) && propProyectos.length > 0 ? propProyectos : PROYECTOS;
  }, [propProyectos]);

  // Lista de Solicitudes realizadas por el usuario
  const [solicitudes, setSolicitudes] = useState([]);
  const [solicitudesLoading, setSolicitudesLoading] = useState(false);
  const [modalMotivoRechazo, setModalMotivoRechazo] = useState(null);
  const [highlightedSolIds, setHighlightedSolIds] = useState(() => new Set());

  const prevEstadosRef = useRef(new Map());
  const hasLoadedSolicitudesRef = useRef(false);
  const highlightTimersRef = useRef(new Map());
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const formatEstadoLabel = useCallback((estado, sol = null) => {
    const est = String(estado || 'PENDIENTE').toUpperCase().trim();
    const isCompra = sol ? esCompraSolicitud(sol) : false;
    if (est === 'DEVUELTA' || est === 'DEVUELTO') return 'Devuelta';
    if (est === 'COMPRADA' || est === 'COMPRADO' || est === 'ENTREGADA' || est === 'ENTREGADO_DIRECTO') return 'Comprada';
    if (est === 'APROBADA' || est === 'APROBADO' || est === 'APROBADA PARA COMPRA' || est === 'APROBADO_COMPRA' || est === 'DESPACHADA') {
      return isCompra ? 'Aprobada (Compra)' : 'Aprobada';
    }
    if (est === 'EN EVALUACION' || est === 'EN EVALUACIÓN' || est === 'EN_EVALUACION') return 'En Evaluación';
    if (est === 'RECHAZADA' || est === 'RECHAZADO') return 'Rechazada';
    return isCompra ? 'En Evaluación' : 'Solicitada / Pendiente';
  }, []);

  const marcarFilaResaltada = useCallback((solId) => {
    if (!solId) return;
    setHighlightedSolIds((prev) => {
      const next = new Set(prev);
      next.add(solId);
      return next;
    });
    const existingTimer = highlightTimersRef.current.get(solId);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
      setHighlightedSolIds((prev) => {
        if (!prev.has(solId)) return prev;
        const next = new Set(prev);
        next.delete(solId);
        return next;
      });
      highlightTimersRef.current.delete(solId);
    }, 1500);
    highlightTimersRef.current.set(solId, timer);
  }, []);

  // Paginación para las 3 pestañas de Mis Asignaciones (5 filas por defecto)
  const [equiposPage, setEquiposPage] = useState(1);
  const [equiposPerPage, setEquiposPerPage] = useState(5);
  const [consumiblesPage, setConsumiblesPage] = useState(1);
  const [consumiblesPerPage, setConsumiblesPerPage] = useState(5);
  const [solicitudesPage, setSolicitudesPage] = useState(1);
  const [solicitudesPerPage, setSolicitudesPerPage] = useState(5);
  const [filtroEstadoSolicitud, setFiltroEstadoSolicitud] = useState('TODOS');
  const SOLICITUDES_PER_PAGE = solicitudesPerPage;

  const getEstadoCategoriaSolicitud = useCallback((sol) => {
    const est = String(sol?.estado || 'PENDIENTE').toUpperCase().trim();
    const esCompra = esCompraSolicitud(sol);
    if (est === 'COMPRADA' || est === 'COMPRADO' || est === 'ENTREGADA' || est === 'ENTREGADO_DIRECTO') {
      return 'comprada';
    }
    if (
      est === 'APROBADA' ||
      est === 'APROBADO' ||
      est === 'APROBADA PARA COMPRA' ||
      est === 'APROBADO_COMPRA' ||
      est === 'DESPACHADA'
    ) {
      return 'aprobada';
    }
    if (
      est === 'EN EVALUACION' ||
      est === 'EN EVALUACIÓN' ||
      est === 'EN_EVALUACION' ||
      (esCompra && (est === 'PENDIENTE' || est === 'PENDIENTES'))
    ) {
      return 'en_evaluacion';
    }
    if (est === 'RECHAZADO' || est === 'RECHAZADA') {
      return 'rechazada';
    }
    return 'solicitada';
  }, []);

  const solicitudesEstadoCounts = useMemo(() => {
    const counts = {
      solicitada: 0,
      en_evaluacion: 0,
      aprobada: 0,
      comprada: 0,
      rechazada: 0,
    };
    solicitudes.forEach((s) => {
      const cat = getEstadoCategoriaSolicitud(s);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [solicitudes, getEstadoCategoriaSolicitud]);

  const filteredSolicitudes = useMemo(() => {
    if (filtroEstadoSolicitud === 'TODOS') return solicitudes;
    return solicitudes.filter((s) => getEstadoCategoriaSolicitud(s) === filtroEstadoSolicitud);
  }, [solicitudes, filtroEstadoSolicitud, getEstadoCategoriaSolicitud]);

  const totalSolicitudesPages = Math.max(1, Math.ceil(filteredSolicitudes.length / SOLICITUDES_PER_PAGE));
  const currentSolicitudesPage = Math.min(solicitudesPage, totalSolicitudesPages);

  useEffect(() => {
    setEquiposPage(1);
    setConsumiblesPage(1);
    setSolicitudesPage(1);
  }, [activeTab]);

  // Cargar solicitudes del usuario en paralelo (/api/solicitudes + /api/solicitudes-compra) con soporte silencioso
  const fetchSolicitudes = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setSolicitudesLoading(true);
      }

      const [resSolicitudes, resCompras] = await Promise.allSettled([
        inventoryApi.getSolicitudes(),
        inventoryApi.getSolicitudesCompra(),
      ]);

      const invList = resSolicitudes.status === 'fulfilled' && Array.isArray(resSolicitudes.value)
        ? resSolicitudes.value
        : [];
      const compList = resCompras.status === 'fulfilled' && Array.isArray(resCompras.value)
        ? resCompras.value
        : [];

      if (resSolicitudes.status === 'rejected') {
        console.warn('Aviso consulta /api/solicitudes en MiPanelUsuarioView:', resSolicitudes.reason?.message);
      }
      if (resCompras.status === 'rejected') {
        console.warn('Aviso consulta /api/solicitudes-compra en MiPanelUsuarioView:', resCompras.reason?.message);
      }

      // Unificar y deduplicar por ID priorizando los datos completos de /api/solicitudes-compra
      const mergedMap = new Map();
      invList.forEach((item) => {
        if (!item || item.id === undefined || item.id === null) return;
        const normalized = esCompraSolicitud(item) ? normalizeCompraParaPanel(item) : item;
        mergedMap.set(String(item.id), normalized);
      });
      compList.forEach((sc) => {
        if (!sc || sc.id === undefined || sc.id === null) return;
        mergedMap.set(String(sc.id), normalizeCompraParaPanel(sc));
      });

      const combinedAll = Array.from(mergedMap.values());

      const userIds = [currentUser?.id, currentUser?.documento]
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
        .map((v) => String(v).trim());
      const userEmail = String(currentUser?.email || '').toLowerCase().trim();
      const nombreNorm = normalizeTextMatch(currentUser?.nombre || currentUser?.nombre_completo);

      const misSols = combinedAll
        .filter((s) => {
          const solIds = [s.usuario_id, s.solicitante_id, s.solicitante_documento]
            .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
            .map((v) => String(v).trim());
          if (solIds.some((sid) => userIds.includes(sid))) return true;

          const solEmail = String(s.solicitante_correo || s.correo || s.email || '').toLowerCase().trim();
          if (userEmail && solEmail && userEmail === solEmail) return true;

          const solNoms = [s.usuario_nombre, s.solicitante_nombre].map(normalizeTextMatch).filter(Boolean);
          return Boolean(nombreNorm && solNoms.some((sn) => sn === nombreNorm || sn.includes(nombreNorm) || nombreNorm.includes(sn)));
        })
        .sort((a, b) => {
          const tA = new Date(a.creado_en || a.created_at || a.fecha_radicado || 0).getTime();
          const tB = new Date(b.creado_en || b.created_at || b.fecha_radicado || 0).getTime();
          return (Number.isFinite(tB) ? tB : 0) - (Number.isFinite(tA) ? tA : 0);
        });

      // Detectar cambios de estado respecto al snapshot previo para feedback visual y toast discreto
      const nextEstados = new Map();
      const cambiosDetectados = [];
      misSols.forEach((sol) => {
        const estUpper = String(sol.estado || 'PENDIENTE').toUpperCase().trim();
        nextEstados.set(sol.id, estUpper);
        if (hasLoadedSolicitudesRef.current) {
          const prevEst = prevEstadosRef.current.get(sol.id);
          if (prevEst && prevEst !== estUpper) {
            cambiosDetectados.push({ id: sol.id, estado: sol.estado, sol });
          }
        }
      });
      prevEstadosRef.current = nextEstados;
      hasLoadedSolicitudesRef.current = true;

      setSolicitudes(misSols);

      if (cambiosDetectados.length > 0) {
        cambiosDetectados.forEach((c) => marcarFilaResaltada(c.id));
        const ultimo = cambiosDetectados[0];
        const label = formatEstadoLabel(ultimo.estado, ultimo.sol);
        if (typeof showInfo === 'function') {
          showInfo('Estado actualizado', `Tu solicitud cambió a: ${label}`);
        } else if (typeof showSuccess === 'function') {
          showSuccess('Estado actualizado', `Tu solicitud cambió a: ${label}`);
        }
      }
    } catch (err) {
      console.warn('Aviso: no se pudieron cargar solicitudes desde API:', err.message);
      if (!silent) {
        setSolicitudes([]);
      }
    } finally {
      if (!silent) {
        setSolicitudesLoading(false);
      }
    }
  }, [currentUser, formatEstadoLabel, marcarFilaResaltada, showInfo, showSuccess]);

  useEffect(() => {
    hasLoadedSolicitudesRef.current = false;
    prevEstadosRef.current = new Map();
    fetchSolicitudes({ silent: false });

    // Suscripción Realtime a cambios en solicitudes y asignaciones del usuario autenticado
    let canal = null;
    const userId = currentUser?.id || currentUser?.documento;
    const filterByUser = currentUser?.id ? `usuario_id=eq.${currentUser.id}` : undefined;

    const handleSolicitudRealtime = (payload) => {
      if (payload.eventType === 'UPDATE' && payload.new) {
        const nuevoEstadoUpper = String(payload.new.estado || 'PENDIENTE').toUpperCase().trim();
        const prevEst = prevEstadosRef.current.get(payload.new.id);
        if (prevEst && prevEst !== nuevoEstadoUpper) {
          prevEstadosRef.current.set(payload.new.id, nuevoEstadoUpper);
          marcarFilaResaltada(payload.new.id);
          const label = formatEstadoLabel(payload.new.estado);
          if (typeof showInfo === 'function') {
            showInfo('Estado actualizado', `Tu solicitud cambió a: ${label}`);
          } else if (typeof showSuccess === 'function') {
            showSuccess('Estado actualizado', `Tu solicitud cambió a: ${label}`);
          }
        }
        setSolicitudes((prev) =>
          prev.map((s) => (s.id === payload.new.id ? { ...s, ...payload.new } : s))
        );
      } else if (payload.eventType === 'DELETE' && payload.old) {
        setSolicitudes((prev) => prev.filter((s) => s.id !== payload.old.id));
      }

      // Recargar silenciosamente para mantener ítems y contadores sincronizados sin mostrar loader
      fetchSolicitudes({ silent: true });
      if (typeof onRefreshRef.current === 'function') {
        onRefreshRef.current({ silent: true });
      }
    };

    try {
      if (supabase) {
        const invConfig = {
          event: '*',
          schema: 'public',
          table: 'solicitudes_inventario',
          ...(filterByUser ? { filter: filterByUser } : {}),
        };
        const compConfig = {
          event: '*',
          schema: 'public',
          table: 'solicitudes_compra',
          ...(filterByUser ? { filter: filterByUser } : {}),
        };

        canal = supabase
          .channel(`cambios-solicitudes-usr-${userId || 'anon'}`)
          .on('postgres_changes', invConfig, handleSolicitudRealtime)
          .on('postgres_changes', compConfig, handleSolicitudRealtime)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'prestamos' },
            () => {
              fetchSolicitudes({ silent: true });
              if (typeof onRefreshRef.current === 'function') {
                onRefreshRef.current({ silent: true });
              }
            }
          )
          .subscribe();
      }
    } catch (e) {
      console.warn('Realtime solicitudes usuario aviso:', e);
    }

    let comprasDebounce = null;
    const unsubscribeCompras = subscribeComprasRealtime({
      onEvent: () => {
        if (comprasDebounce) clearTimeout(comprasDebounce);
        comprasDebounce = setTimeout(() => {
          comprasDebounce = null;
          fetchSolicitudes({ silent: true });
          if (typeof onRefreshRef.current === 'function') {
            onRefreshRef.current({ silent: true });
          }
        }, 300);
      },
    });

    // Respaldo de sincronización: visibilitychange, focus y polling silencioso cada 18s (solo pestaña activa)
    const syncSilent = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchSolicitudes({ silent: true });
      if (typeof onRefreshRef.current === 'function') {
        onRefreshRef.current({ silent: true });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSilent();
      }
    };

    const pollInterval = setInterval(syncSilent, 18000);
    window.addEventListener('focus', syncSilent);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleLocalSol = () => {
      fetchSolicitudes({ silent: true });
      if (typeof onRefreshRef.current === 'function') {
        onRefreshRef.current({ silent: true });
      }
    };
    window.addEventListener('siga:solicitud_creada', handleLocalSol);
    window.addEventListener('siga:solicitud_resuelta', handleLocalSol);

    return () => {
      if (comprasDebounce) clearTimeout(comprasDebounce);
      unsubscribeCompras();
      clearInterval(pollInterval);
      window.removeEventListener('focus', syncSilent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('siga:solicitud_creada', handleLocalSol);
      window.removeEventListener('siga:solicitud_resuelta', handleLocalSol);
      highlightTimersRef.current.forEach((t) => clearTimeout(t));
      highlightTimersRef.current.clear();
      if (canal && supabase) {
        supabase.removeChannel(canal);
      }
    };
  }, [currentUser, fetchSolicitudes, formatEstadoLabel, marcarFilaResaltada, showInfo, showSuccess]);

  // Normalizar nombre del usuario activo para match flexible
  const currentUserNameNorm = useMemo(() => {
    return (currentUser?.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }, [currentUser]);

  // 1. Equipos Asignados a la custodia del usuario
  const misEquiposAsignados = useMemo(() => {
    // Buscar en movements de tipo 'prestamo'
    const prestamosDelUsuario = movements.filter((m) => {
      if (m.type !== 'prestamo') return false;
      const solicitanteNorm = (m.person || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      return solicitanteNorm.includes(currentUserNameNorm) || currentUserNameNorm.includes(solicitanteNorm);
    });

    // También buscar en los ítems de tipo 'equipo' cuyas unidades tengan como responsable a este usuario
    const equiposDirectos = [];
    (items || []).forEach((item) => {
      if (item.itemType === 'equipo' && Array.isArray(item.units)) {
        item.units.forEach((u) => {
          const respNorm = (u.responsable || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          if (respNorm && (respNorm.includes(currentUserNameNorm) || currentUserNameNorm.includes(respNorm))) {
            equiposDirectos.push({
              placa: u.placa || u.code,
              nombre: item.name,
              modelo: u.model || 'Estándar',
              serial: u.serial || '—',
              sede: u.sede || item.sede || 'Medellín',
              ubicacion_estante: u.ubicacion_estante || item.ubicacion_estante || '',
              fechaEntrega: item.dateAdded || today(),
              fechaDevolucion: '2026-11-30',
              status: u.status || 'prestado',
              rawItem: item,
            });
          }
        });
      }
    });

    // Consolidar préstamos
    const listadoFinal = [];
    const placasVistas = new Set();

    prestamosDelUsuario.forEach((p) => {
      const placa = (p.unitCodes && p.unitCodes[0]) || p.itemId || 'P-ACT';
      placasVistas.add(placa);
      listadoFinal.push({
        placa,
        nombre: p.itemName || 'Equipo Tecnológico',
        modelo: 'Equipo Corporativo Lenovo / HP',
        serial: p.serial || 'PF1HL0-FMO',
        sede: p.sede || 'Medellín',
        ubicacion_estante: p.ubicacion_estante || 'En Campo',
        fechaEntrega: p.date,
        fechaDevolucion: p.expectedReturn || '—',
        status: p.status === 'activo' ? 'prestado' : 'devuelto',
        rawMov: p,
      });
    });

    equiposDirectos.forEach((eq) => {
      if (!placasVistas.has(eq.placa)) {
        listadoFinal.push(eq);
      }
    });

    // Si aún no hay asignaciones para este usuario (demo), mostrar equipos asignados representativos
    if (listadoFinal.length === 0) {
      return [
        {
          placa: 'P1',
          nombre: 'Laptops Lenovo ThinkPad L14 Gen 3',
          modelo: 'ThinkPad L14 Gen 3 (Core i5, 16GB RAM)',
          serial: 'PF1HL01A',
          sede: currentUser?.sede || 'Medellín',
          ubicacion_estante: 'En Campo - Lab STEAM',
          fechaEntrega: '2026-08-15',
          fechaDevolucion: '2026-11-30',
          status: 'prestado',
        },
        {
          placa: 'EQ-PR-02',
          nombre: 'Video Proyector Epson PowerLite E20',
          modelo: 'PowerLite E20 3400 Lúmenes HDMI',
          serial: 'EP-998877A',
          sede: currentUser?.sede || 'Medellín',
          ubicacion_estante: 'En Campo - Aula Móvil',
          fechaEntrega: '2026-09-01',
          fechaDevolucion: '2026-10-31',
          status: 'prestado',
        },
      ];
    }

    return listadoFinal;
  }, [movements, items, currentUserNameNorm, currentUser]);

  // 2. Consumibles e Insumos recibidos por el usuario (Agrupados por remisión)
  const misConsumiblesRecibidos = useMemo(() => {
    const entregasUsuario = movements.filter((m) => {
      if (m.type !== 'entrega') return false;
      const respNorm = (m.person || m.responsable_recibe || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      return respNorm.includes(currentUserNameNorm) || currentUserNameNorm.includes(respNorm);
    });

    if (entregasUsuario.length === 0) {
      // Entregas de demostración vinculadas
      return [
        {
          id: 'rem-demo-01',
          remision_id: 'ACTA-2026-094',
          codigo_acta: 'ACTA-2026-094',
          date: '2026-09-15',
          sede: currentUser?.sede || 'Medellín',
          proyecto: 'Semillero STEAM & Robótica',
          motivo: 'Dotación de motores y sensores para taller de robótica móvil',
          items: [
            { nombre: 'ARDUINO UNO R3 (Original + Cable)', cantidad: 5 },
            { nombre: 'Motores DC TT Amarillo con Reductora', cantidad: 10 },
            { nombre: 'Sensores Ultrasónicos HC-SR04', cantidad: 8 },
            { nombre: 'Cables Jumpers Dupont (Paquete x40)', cantidad: 4 },
          ],
          total_unidades: 27,
        },
        {
          id: 'rem-demo-02',
          remision_id: 'ACTA-2026-102',
          codigo_acta: 'ACTA-2026-102',
          date: '2026-10-02',
          sede: currentUser?.sede || 'Medellín',
          proyecto: 'Clubes de Ciencia & STEAM',
          motivo: 'Suministros de papelería y bitácoras para estudiantes',
          items: [
            { nombre: 'Resmas de Papel Carta Reprograf (75g)', cantidad: 3 },
            { nombre: 'Marcadores Borrables Expo Surtidos (Caja)', cantidad: 2 },
            { nombre: 'Libretas de Bitácora STEAM Marina Orth', cantidad: 25 },
          ],
          total_unidades: 30,
        },
      ];
    }

    return entregasUsuario;
  }, [movements, currentUserNameNorm, currentUser]);

  const handleVerDetalleEquipo = (eq) => {
    setActivoSeleccionado({
      placa: eq.placa,
      nombre: eq.nombre,
      modelo: eq.modelo,
      serial: eq.serial || '—',
      sede: eq.sede,
      ubicacion: eq.sede,
      ubicacion_estante: eq.ubicacion_estante || 'En Campo',
      estado: eq.status === 'prestado' ? 'En campo' : 'Disponible',
      custodio: currentUser?.nombre,
      categoria: 'Equipos de Cómputo',
      fechaEntrega: eq.fechaEntrega,
      fechaDevolucion: eq.fechaDevolucion,
      condicion: 'Bueno',
      isEquipo: true,
    });
    setModalDetalleOpen(true);
  };

  const handleVerQR = (eq) => {
    const itemActual = eq || activoSeleccionado;
    if (!itemActual) return;
    setItemParaQR({
      ...itemActual,
      code: itemActual.placa || itemActual.code || itemActual.id,
      placa: itemActual.placa || itemActual.code || itemActual.id,
      nombre: itemActual.nombre || itemActual.name || 'Equipo Tecnológico',
      name: itemActual.nombre || itemActual.name || 'Equipo Tecnológico',
      modelo: itemActual.modelo || itemActual.model || 'Estándar',
      model: itemActual.modelo || itemActual.model || 'Estándar',
      serial: itemActual.serial || '—',
      sede: itemActual.sede || 'Medellín',
      estado: itemActual.status || itemActual.estado || 'En Custodia',
      status: itemActual.status || itemActual.estado || 'En Custodia',
      custodio: currentUser?.nombre || 'Docente Asignado',
    });
    setModalQROpen(true);
  };

  const usuario = currentUser;
  const pestanaActiva = activeTab;
  const setPestanaActiva = setActiveTab;
  const equiposAsignados = misEquiposAsignados;
  const remisiones = misConsumiblesRecibidos;

  const solicitudesPendientesCount = useMemo(
    () =>
      (solicitudes || []).filter((s) => {
        const est = String(s?.estado || '').toUpperCase();
        return est.includes('PENDIENT') || est.includes('SOLICITAD') || est.includes('EVALU');
      }).length,
    [solicitudes]
  );

  const solicitudesAprobadasCount = useMemo(
    () =>
      (solicitudes || []).filter((s) => {
        const est = String(s?.estado || '').toUpperCase();
        return (
          est.includes('APROBAD') ||
          est.includes('COMPRAD') ||
          est.includes('INGRESAD') ||
          est.includes('ENTREGAD') ||
          est.includes('DESPACHAD')
        );
      }).length,
    [solicitudes]
  );

  const formadorHeroKpis = [
    {
      key: 'equipos',
      label: 'Mis Equipos Asignados',
      value: equiposAsignados.length,
      sub: 'En custodia',
      onClick: () => setPestanaActiva('equipos'),
    },
    {
      key: 'consumibles',
      label: 'Consumibles Recibidos',
      value: remisiones.length,
      sub: 'Actas / remisiones',
      onClick: () => setPestanaActiva('consumibles'),
    },
    {
      key: 'pendientes',
      label: 'Solicitudes Pendientes',
      value: solicitudesPendientesCount,
      sub: 'En revisión',
      onClick: () => setPestanaActiva('solicitudes'),
    },
    {
      key: 'aprobadas',
      label: 'Aprobadas / Gestionadas',
      value: solicitudesAprobadasCount,
      sub: 'Confirmadas',
      onClick: () => setPestanaActiva('solicitudes'),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* HERO BANNER VISORTH PARA FORMADOR STEAM */}
      <VisorthHeroBanner
        eyebrow="MI ESPACIO · FORMADOR STEAM"
        title="Mis Solicitudes y Asignaciones"
        subtitle={`Bienvenido(a), ${usuario?.nombre || 'Docente'} (Doc. ${usuario?.documento || '—'}) · ${usuario?.cargo || 'Formador STEAM'}`}
        kpis={formadorHeroKpis}
        actionSlot={
          <button
            type="button"
            onClick={() => setModalSolicitudOpen(true)}
            className="btn btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '9px',
              padding: '10px 18px',
              borderRadius: '12px',
              backgroundColor: '#ABD037',
              color: '#013A53',
              border: 'none',
              fontFamily: "'Poppins', sans-serif",
              fontSize: '13.5px',
              fontWeight: 700,
              letterSpacing: '0.01em',
              whiteSpace: 'nowrap',
              boxShadow: '0 6px 18px rgba(171, 208, 55, 0.35)',
              cursor: 'pointer',
            }}
            title="Crear una nueva solicitud de equipos o materiales para tus actividades formativas"
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '24px',
                height: '24px',
                borderRadius: '7px',
                backgroundColor: 'rgba(1, 58, 83, 0.14)',
                color: '#013A53',
                flexShrink: 0,
              }}
            >
              <PackagePlus size={15} style={{ strokeWidth: 2.4, color: '#013A53' }} />
            </span>
            <span>+ Solicitar Equipo o Material</span>
          </button>
        }
      />

      {/* Pestañas de Navegación Institucionales FMO */}
      <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
        {[
          {
            id: 'equipos',
            label: 'Mis Equipos Asignados',
            icon: Laptop,
            count: equiposAsignados?.length || 0,
            ariaLabel: 'Ver equipos asignados bajo mi responsabilidad',
          },
          {
            id: 'consumibles',
            label: 'Mis Consumibles Recibidos',
            icon: Package,
            count: remisiones?.length || 0,
            ariaLabel: 'Ver consumibles y materiales recibidos',
          },
          {
            id: 'solicitudes',
            label: 'Mis Solicitudes',
            icon: ClipboardList,
            count: solicitudes?.length || 0,
            ariaLabel: 'Ver historial de mis solicitudes',
          },
        ].map((tab) => {
          const isActive = pestanaActiva === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPestanaActiva(tab.id)}
              aria-label={tab.ariaLabel}
              className={`group relative inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'shadow-sm'
                  : 'hover:-translate-y-0.5'
              }`}
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontSize: '13.5px',
                fontWeight: isActive ? 700 : 600,
                backgroundColor: isActive ? '#abd037' : 'var(--surface-2, #ffffff)',
                color: isActive ? '#013a52' : '#6d6e71',
                border: isActive ? '1.5px solid #96b82d' : '1.5px solid var(--line, #e2e8f0)',
                boxShadow: isActive ? '0 3px 12px rgba(171, 208, 55, 0.4)' : '0 1px 3px rgba(0, 0, 0, 0.03)',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.borderColor = '#abd037';
                  e.currentTarget.style.color = '#013a52';
                  e.currentTarget.style.backgroundColor = '#fafcf2';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.borderColor = 'var(--line, #e2e8f0)';
                  e.currentTarget.style.color = '#6d6e71';
                  e.currentTarget.style.backgroundColor = 'var(--surface-2, #ffffff)';
                }
              }}
            >
              {/* Contenedor Micro-badge para el Icono Vectorial */}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '7px',
                  backgroundColor: isActive ? 'rgba(1, 58, 82, 0.12)' : 'rgba(109, 110, 113, 0.08)',
                  color: isActive ? '#013a52' : '#6d6e71',
                  transition: 'all 0.15s ease',
                  flexShrink: 0,
                }}
              >
                <Icon size={14.5} style={{ strokeWidth: 2.3 }} />
              </span>

              {/* Texto de la Pestaña */}
              <span style={{ letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
                {tab.label}
              </span>

              {/* Badge Contador Oficial */}
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1.5px 8px',
                  minWidth: '20px',
                  borderRadius: '9999px',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  backgroundColor: isActive ? '#013a52' : 'rgba(109, 110, 113, 0.12)',
                  color: isActive ? '#ffffff' : '#6d6e71',
                  transition: 'all 0.15s ease',
                  boxShadow: isActive ? '0 1px 3px rgba(1, 58, 82, 0.25)' : 'none',
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* =========================================================================
          PESTAÑA 1: MIS EQUIPOS ASIGNADOS
          ========================================================================= */}
      {activeTab === 'equipos' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="section-header" style={{ marginBottom: '2px' }}>
            <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Dispositivos y Laptops Bajo Mi Responsabilidad</span>
              <span className="pill default" style={{ fontSize: '11px', padding: '2px 8px' }}>
                {misEquiposAsignados.length} activos
              </span>
            </h2>
            <span className="section-subtitle" style={{ fontSize: '12.5px' }}>
              Equipos de cómputo y formación tecnológica asignados temporalmente para actividades pedagógicas
            </span>
          </div>

          <div className="panel" style={{ paddingBottom: '0', overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <table style={{ tableLayout: 'fixed', width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ width: '11%', padding: '10px 8px', textAlign: 'center' }}>PLACA</th>
                    <th style={{ width: '27%', padding: '10px 10px', textAlign: 'left' }}>EQUIPO Y MODELO</th>
                    <th style={{ width: '13%', padding: '10px 8px', textAlign: 'center' }}>SEDE</th>
                    <th style={{ width: '13%', padding: '10px 8px', textAlign: 'center' }}>F. ENTREGA</th>
                    <th style={{ width: '14%', padding: '10px 8px', textAlign: 'center' }}>F. DEVOLUCIÓN</th>
                    <th style={{ width: '11%', padding: '10px 6px', textAlign: 'center' }}>ESTADO</th>
                    <th style={{ width: '11%', padding: '10px 8px', textAlign: 'center' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {misEquiposAsignados.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
                        No tienes equipos tecnológicos asignados en este momento.
                      </td>
                    </tr>
                  ) : (
                    misEquiposAsignados
                      .slice(
                        (Math.min(equiposPage, Math.max(1, Math.ceil(misEquiposAsignados.length / equiposPerPage))) - 1) * equiposPerPage,
                        Math.min(equiposPage, Math.max(1, Math.ceil(misEquiposAsignados.length / equiposPerPage))) * equiposPerPage
                      )
                      .map((eq, i) => (
                      <tr
                        key={i}
                        className="h-auto hover:bg-slate-500/5"
                        style={{ borderBottom: '1px solid var(--border)' }}
                      >
                        {/* 1. PLACA */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          <button
                            type="button"
                            onClick={() => handleVerDetalleEquipo(eq)}
                            className="badge-placa"
                            title={`Consultar ficha técnica de ${eq.placa}`}
                          >
                            <span className="truncate">{eq.placa}</span>
                          </button>
                        </td>

                        {/* 2. EQUIPO & MODELO */}
                        <td style={{ padding: '9px 10px', verticalAlign: 'middle', overflow: 'hidden' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0, overflow: 'hidden' }}>
                            <strong
                              className="item-title truncate"
                              title={eq.nombre}
                              style={{
                                fontSize: '12.5px',
                                color: 'var(--text-h)',
                                fontWeight: 700,
                                lineHeight: 1.25,
                                maxWidth: '100%',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {eq.nombre}
                            </strong>
                            <span
                              title={eq.modelo}
                              style={{
                                fontSize: '11px',
                                color: 'var(--text-dim)',
                                maxWidth: '100%',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {eq.modelo}
                            </span>
                          </div>
                        </td>

                        {/* 3. SEDE */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                          <span
                            className="sede-badge municipal"
                            title={formatSede(eq.sede)}
                            style={{ fontSize: '11px', padding: '2px 8px', display: 'inline-block' }}
                          >
                            {formatSede(eq.sede)}
                          </span>
                        </td>

                        {/* 4. FECHA DE ENTREGA */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span style={{ fontFamily: "'Poppins', sans-serif", fontSize: '12px', color: 'var(--text)' }}>
                            {formatFechaCompacta(eq.fechaEntrega)}
                          </span>
                        </td>

                        {/* 5. FECHA DE DEVOLUCIÓN */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              fontFamily: "'Poppins', sans-serif",
                              fontSize: '12px',
                              color: 'var(--text)',
                            }}
                          >
                            {formatFechaCompacta(eq.fechaDevolucion)}
                          </span>
                        </td>

                        {/* 6. ESTADO */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span
                            className={`pill ${eq.status === 'prestado' ? 'prestado' : 'ok'}`}
                            style={{ fontSize: '11px', padding: '2px 8px' }}
                          >
                            {eq.status === 'prestado' ? 'En Custodia' : 'Reintegrado'}
                          </span>
                        </td>

                        {/* 7. ACCIONES */}
                        <td style={{ textAlign: 'center', padding: '9px 6px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                            <button
                              type="button"
                              onClick={() => handleVerDetalleEquipo(eq)}
                              className="btn small ghost"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 8px',
                                fontSize: '11.5px',
                                borderRadius: '6px',
                                borderColor: 'var(--border)',
                              }}
                              title="Consultar ficha técnica completa del equipo"
                            >
                              <Eye style={{ width: '13px', height: '13px' }} className="text-sky-400" />
                              <span>Detalle</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleVerQR(eq)}
                              className="btn small ghost"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '28px',
                                height: '28px',
                                padding: '4px',
                                borderRadius: '6px',
                                borderColor: 'var(--border)',
                                cursor: 'pointer',
                              }}
                              title="Ver e Imprimir Código QR del Equipo"
                            >
                              <QrCode style={{ width: '14px', height: '14px', color: '#84CC16' }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {misEquiposAsignados.length > 0 && (
              <TablePagination
                totalItems={misEquiposAsignados.length}
                currentPage={Math.min(equiposPage, Math.max(1, Math.ceil(misEquiposAsignados.length / equiposPerPage)))}
                perPage={equiposPerPage}
                onPageChange={setEquiposPage}
                onPerPageChange={setEquiposPerPage}
                itemLabel="equipos"
              />
            )}
          </div>
        </section>
      )}

      {/* =========================================================================
          PESTAÑA 2: MIS CONSUMIBLES RECIBIDOS
          ========================================================================= */}
      {activeTab === 'consumibles' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="section-header" style={{ marginBottom: '2px' }}>
            <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Historial de Entregas y Materiales Recibidos</span>
              <span className="pill default" style={{ fontSize: '11px', padding: '2px 8px' }}>
                {misConsumiblesRecibidos.length} remisiones
              </span>
            </h2>
            <span className="section-subtitle" style={{ fontSize: '12.5px' }}>
              Insumos de robótica, electrónica y papelería entregados para el desarrollo de talleres STEAM
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {misConsumiblesRecibidos.length === 0 ? (
              <div className="panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
                Aún no tienes remisiones de consumibles registradas.
              </div>
            ) : (
              <>
                {misConsumiblesRecibidos
                  .slice(
                    (Math.min(consumiblesPage, Math.max(1, Math.ceil(misConsumiblesRecibidos.length / consumiblesPerPage))) - 1) * consumiblesPerPage,
                    Math.min(consumiblesPage, Math.max(1, Math.ceil(misConsumiblesRecibidos.length / consumiblesPerPage))) * consumiblesPerPage
                  )
                  .map((rem, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4 mb-4"
              >
                {/* Barra superior de la tarjeta */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2.5 py-1 rounded-md text-xs font-sans font-semibold tracking-wide bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {rem.codigo_acta || rem.remision_id || rem.id || `REM-${idx + 1}`}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-300 font-medium">
                      Fecha: <strong className="text-slate-700 dark:text-slate-100 font-semibold">{fmtDate(rem.date || rem.fecha_entrega)}</strong>
                    </span>
                  </div>

                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-700/80 self-start sm:self-auto"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      width: 'fit-content',
                      maxWidth: 'max-content',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      color: 'var(--lime-color, #bef264)',
                    }}
                  >
                    <CheckCircle2 size={14} className="w-3.5 h-3.5" style={{ flexShrink: 0 }} />
                    <span>Despacho Confirmado</span>
                  </span>
                </div>

                {/* Información de destino y proyecto */}
                <div>
                  <p className="text-sm text-slate-800 dark:text-slate-100 font-medium">
                    Destino: <strong className="font-semibold text-slate-900 dark:text-white">{rem.sede || 'Medellín'}</strong> · Proyecto: <strong className="font-semibold text-slate-900 dark:text-white">{rem.proyecto || 'Talleres STEAM'}</strong>
                  </p>
                  {rem.motivo && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 italic mt-0.5">
                      Motivo: {rem.motivo}
                    </p>
                  )}
                </div>

                {/* Sección de Materiales Entregados */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-300 mb-2">
                    MATERIALES ENTREGADOS ({Array.isArray(rem.items) ? rem.items.length : 1} ÍTEMS):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(rem.items) && rem.items.length > 0 ? (
                      rem.items.map((it, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          <span style={{ color: 'var(--text, #f8fafc)' }}>📦 {it.nombre || it.material || 'Consumible'}</span>
                          <span className="px-1.5 py-0.5 rounded bg-lime-100 text-lime-900 dark:bg-lime-950/80 dark:text-lime-300 font-bold text-[10px]" style={{ color: 'var(--lime-color, #bef264)' }}>
                            x{it.cantidad || it.cantidadEntrega || 1}
                          </span>
                        </span>
                      ))
                    ) : (
                      <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100">
                        <span style={{ color: 'var(--text, #f8fafc)' }}>📦 {rem.itemName || 'Material de Robótica'}</span>
                        <span className="px-1.5 py-0.5 rounded bg-lime-100 text-lime-900 dark:bg-lime-950/80 dark:text-lime-300 font-bold text-[10px]" style={{ color: 'var(--lime-color, #bef264)' }}>
                          x{rem.qty || 1}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
                ))}
                <div className="panel" style={{ overflow: 'hidden', padding: 0 }}>
                  <TablePagination
                    totalItems={misConsumiblesRecibidos.length}
                    currentPage={Math.min(consumiblesPage, Math.max(1, Math.ceil(misConsumiblesRecibidos.length / consumiblesPerPage)))}
                    perPage={consumiblesPerPage}
                    onPageChange={setConsumiblesPage}
                    onPerPageChange={setConsumiblesPerPage}
                    itemLabel="remisiones"
                    style={{ borderTop: 'none' }}
                  />
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* =========================================================================
          PESTAÑA 3: MIS SOLICITUDES
          ========================================================================= */}
      {activeTab === 'solicitudes' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="section-header" style={{ marginBottom: '2px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>Requerimientos de Equipos e Insumos</span>
                <span className="pill default" style={{ fontSize: '11px', padding: '2px 8px' }}>
                  {solicitudes.length} solicitudes
                </span>
              </h2>
              <span className="section-subtitle" style={{ fontSize: '12.5px' }}>
                Solicita las herramientas, kits de robótica e insumos que necesitas para crear experiencias de aprendizaje que dejan huella en tus estudiantes.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setModalSolicitudOpen(true)}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                borderRadius: '10px',
                backgroundColor: '#abd037',
                color: '#013a52',
                border: 'none',
                fontFamily: "'Poppins', sans-serif",
                fontSize: '12.5px',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 10px rgba(171, 208, 55, 0.35)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#96b82d';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#abd037';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              <PackagePlus size={15} style={{ strokeWidth: 2.4, color: '#013a52' }} />
              <span>+ Nueva Solicitud</span>
            </button>
          </div>

          {solicitudes.length > 0 && (
            <div className="historial-filter-bar" role="group" aria-label="Filtrar solicitudes por estado">
              <span className="solicitud-filter-label">Estado:</span>
              {[
                { key: 'TODOS', label: 'Todas', count: solicitudes.length, icon: LayoutGrid, accent: '#7B2CBF' },
                { key: 'solicitada', label: 'Solicitada', count: solicitudesEstadoCounts.solicitada, icon: Hourglass, accent: '#D97706' },
                { key: 'en_evaluacion', label: 'En Evaluación', count: solicitudesEstadoCounts.en_evaluacion, icon: Clock, accent: '#7B2CBF' },
                { key: 'aprobada', label: 'Aprobada', count: solicitudesEstadoCounts.aprobada, icon: CheckCircle2, accent: '#16A34A' },
                { key: 'comprada', label: 'Comprada', count: solicitudesEstadoCounts.comprada, icon: ShoppingCart, accent: '#00ABCC' },
                { key: 'rechazada', label: 'Rechazada', count: solicitudesEstadoCounts.rechazada, icon: XCircle, accent: '#EF4625' },
              ].map((pill) => {
                const Icon = pill.icon;
                const isActive = filtroEstadoSolicitud === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    className={`historial-filter-pill${isActive ? ' active' : ''}`}
                    style={{ '--pill-accent': pill.accent }}
                    aria-pressed={isActive}
                    onClick={() => {
                      setFiltroEstadoSolicitud(pill.key);
                      setSolicitudesPage(1);
                    }}
                  >
                    <span className="historial-filter-pill-icon" aria-hidden="true">
                      <Icon size={14} strokeWidth={2.2} />
                    </span>
                    <span>{pill.label}</span>
                    <span className="historial-filter-count">{pill.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            className="panel"
            style={{ minHeight: '340px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden', paddingBottom: 0 }}
          >
            {solicitudesLoading ? (
              <TableLoader
                title="Cargando datos..."
                subtitle="Consultando tus solicitudes radicadas"
                icon={ClipboardList}
                showSkeleton={false}
              />
            ) : solicitudes.length === 0 ? (
              <div className="empty" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '32px 16px' }}>
                <span>📋</span>
                <p>Aún no has radicado solicitudes. Usa el botón '+ Nueva Solicitud' cuando necesites equipos o materiales para tus talleres.</p>
                <button
                  type="button"
                  onClick={() => setModalSolicitudOpen(true)}
                  className="btn btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 18px',
                    borderRadius: '10px',
                    backgroundColor: '#abd037',
                    color: '#013a52',
                    border: 'none',
                    fontFamily: "'Poppins', sans-serif",
                    fontSize: '13px',
                    fontWeight: 700,
                    boxShadow: '0 2px 10px rgba(171, 208, 55, 0.35)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#96b82d';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#abd037';
                  }}
                >
                  <PackagePlus size={15} style={{ strokeWidth: 2.4, color: '#013a52' }} />
                  <span>+ Nueva Solicitud</span>
                </button>
              </div>
            ) : filteredSolicitudes.length === 0 ? (
              <div className="solicitud-filter-empty">
                <p style={{ margin: 0 }}>No hay solicitudes con el estado seleccionado.</p>
                <button
                  type="button"
                  className="historial-filter-pill active"
                  onClick={() => {
                    setFiltroEstadoSolicitud('TODOS');
                    setSolicitudesPage(1);
                  }}
                >
                  Ver todas ({solicitudes.length})
                </button>
              </div>
            ) : (
              <div className="table-responsive w-full overflow-x-auto" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <table style={{ width: '100%', minWidth: '860px', tableLayout: 'auto' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '125px', minWidth: '115px' }}>Fecha Radicado</th>
                      <th style={{ width: '210px', minWidth: '195px' }}>Tipo de Solicitud</th>
                      <th style={{ minWidth: '210px' }}>Ítems Solicitados (Resumen)</th>
                      <th style={{ width: '120px', minWidth: '110px' }}>Sede</th>
                      <th style={{ minWidth: '185px' }}>Motivo / Justificación</th>
                      <th style={{ width: '165px', minWidth: '155px', textAlign: 'center', paddingRight: '14px' }}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSolicitudes
                      .slice((currentSolicitudesPage - 1) * SOLICITUDES_PER_PAGE, currentSolicitudesPage * SOLICITUDES_PER_PAGE)
                      .map((sol) => {
                        const estadoUpper = String(sol.estado || 'PENDIENTE').toUpperCase().trim();
                        const rawTipo = (sol.tipo_solicitud || sol.tipo || '').toUpperCase();
                        const esCompra = esCompraSolicitud(sol);
                        const esConsumible = !esCompra && rawTipo.includes('CONSUMIB');
                        const fechaRad = sol.creado_en || sol.fecha_radicado || sol.created_at || '';
                        const radicadoCompra = esCompra ? formatRadicadoCorto(sol.id, sol.radicado) : '';
                        const itemsMostrar = Array.isArray(sol.items_solicitud) && sol.items_solicitud.length > 0
                          ? sol.items_solicitud
                          : (Array.isArray(sol.items) ? sol.items : []);
                        const obsCoordinador = sol.observaciones_coordinador || sol.observaciones_admin || '';

                        return (
                          <tr
                            key={sol.id}
                            className={highlightedSolIds.has(sol.id) ? 'solicitud-row-highlight bg-[#ABD037]/15 transition-colors duration-1000' : 'transition-colors duration-1000'}
                            style={{ height: '52px' }}
                          >
                            <td className="mono-num" style={{ whiteSpace: 'nowrap', padding: '10px 12px', verticalAlign: 'middle' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <span>{fmtDate(fechaRad)}</span>
                                {radicadoCompra && (
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-dim, #64748b)' }}>
                                    {radicadoCompra}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px', width: '210px', minWidth: '195px', maxWidth: '220px', overflow: 'hidden' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', maxWidth: '100%', overflow: 'hidden' }}>
                                {renderTipoSolicitud(sol)}
                                {(() => {
                                  const rawProy = sol.proyecto_steam || sol.proyecto_steam_id || sol.proyecto;
                                  const nomProy = normalizeProyectoNombre(rawProy);
                                  if (!nomProy) return null;
                                  return (
                                    <span
                                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100/90 dark:bg-slate-800 text-[#013a52] dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 shadow-2xs max-w-full overflow-hidden"
                                      title={`Proyecto STEAM vinculado: ${nomProy}`}
                                      style={{
                                        maxWidth: '190px',
                                        boxSizing: 'border-box',
                                        fontFamily: "'Poppins', sans-serif",
                                      }}
                                    >
                                      <span style={{ color: '#abd037', fontWeight: 800, fontSize: '13px', lineHeight: 1, flexShrink: 0 }}>•</span>
                                      <span
                                        className="truncate block flex-1 min-w-0"
                                        style={{
                                          display: 'block',
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                          minWidth: 0,
                                          maxWidth: '160px',
                                        }}
                                      >
                                        {nomProy}
                                      </span>
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {itemsMostrar.length > 0 ? (
                                  <div className="solicitud-items-list">
                                    {itemsMostrar.map((it, idx) => {
                                      const nombreItem =
                                        it.nombre_sugerido || it.nombre_item || it.nombre || sol.nombre_producto || 'Producto';
                                      return (
                                        <span key={idx} className="solicitud-item-chip" title={nombreItem}>
                                          <span className="solicitud-item-chip-name">{nombreItem}</span>
                                          <span className="solicitud-item-chip-qty">
                                            ×{it.cantidad ?? it.cantidad_solicitada ?? sol.cantidad ?? 1}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span style={{ color: 'var(--text-dim, #94a3b8)', fontSize: '12px' }}>Sin ítems detallados</span>
                                )}
                                {(() => {
                                  const fDev = sol.fecha_requerida || sol.fecha_devolucion_estimada || sol.fecha_devolucion_esperada || sol.fecha_devolucion || sol.fecha_retorno || sol.fecha_limite;
                                  if (esCompra) {
                                    const fechaReqFormatted = fDev ? formatearFechaSegura(fDev) : '';
                                    return (
                                      <span style={{ fontSize: '11px', color: 'var(--text-dim, #64748b)', fontWeight: 600 }}>
                                        Fecha requerida:{' '}
                                        {fechaReqFormatted ? (
                                          <strong className="mono-num" style={{ color: '#16a34a', fontWeight: 800 }}>{fechaReqFormatted}</strong>
                                        ) : (
                                          <span style={{ fontStyle: 'italic' }}>Por definir</span>
                                        )}
                                      </span>
                                    );
                                  }
                                  if (esConsumible) return null;
                                  const fechaFormateada = fDev ? formatearFechaSegura(fDev) : '';
                                  return (
                                    <span style={{ fontSize: '11px', color: 'var(--text-dim, #94a3b8)' }}>
                                      Retorno pactado:{' '}
                                      {fechaFormateada ? (
                                        <strong className="mono-num" style={{ color: 'var(--text, #f8fafc)' }}>{fechaFormateada}</strong>
                                      ) : (
                                        <span style={{ color: 'var(--text-dim, #94a3b8)', fontStyle: 'italic' }}>Sin fecha pactada</span>
                                      )}
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                              <span className="sede-badge municipal" style={{ padding: '2px 8px', fontSize: '11px' }}>
                                {sol.sede || 'Medellín'}
                              </span>
                            </td>
                            <td className="wrap" title={sol.justificacion || sol.motivo} style={{ padding: '10px 12px', fontSize: '12.5px', color: 'var(--text, #f8fafc)' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ maxHeight: '42px', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text, #f8fafc)' }}>
                                  {sol.justificacion || sol.motivo || '—'}
                                </div>
                                {esCompra && obsCoordinador && (
                                  <div
                                    style={{
                                      fontSize: '11px',
                                      color: estadoUpper.includes('RECHAZ') ? '#dc2626' : '#0284c7',
                                      fontWeight: 600,
                                      lineHeight: 1.3,
                                    }}
                                    title={`Observaciones de evaluación: ${obsCoordinador}`}
                                  >
                                    Obs.: {obsCoordinador}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '10px 14px 10px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                              {(() => {
                                const est = estadoUpper;
                                const obsCoord = sol.observaciones_coordinador || sol.observaciones_admin || sol.motivo_rechazo || '';

                                // 1. COMPRADA
                                if (est === 'COMPRADA' || est === 'COMPRADO' || est === 'ENTREGADA' || est === 'ENTREGADO_DIRECTO') {
                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                      <span
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-100 text-cyan-900 border border-cyan-400 dark:bg-cyan-950/40 dark:text-cyan-300"
                                        title="Adquisición efectuada por la Fundación. Ítems en proceso de entrega o ingreso a inventario."
                                      >
                                        <CheckCircle2 size={13} className="text-cyan-600 dark:text-cyan-400" />
                                        <span>Comprada</span>
                                      </span>
                                      <span style={{ fontSize: '10.5px', color: '#0284c7', fontWeight: 600 }}>
                                        {sol.ingresado_inventario ? 'En inventario FMO' : 'En camino / Bodega'}
                                      </span>
                                    </div>
                                  );
                                }

                                // 2. APROBADA (COMPRA) / APROBADA
                                if (est === 'APROBADA' || est === 'APROBADO' || est === 'APROBADA PARA COMPRA' || est === 'APROBADO_COMPRA' || est === 'DESPACHADA') {
                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                      <span
                                        className="badge-estado-aprobado"
                                        title={esCompra ? 'Aprobada por la Coordinación STEAM para adquisición.' : 'Solicitud aprobada'}
                                      >
                                        <CheckCircle2 size={13} />
                                        <span>{esCompra ? 'Aprobada (Compra)' : 'Aprobada'}</span>
                                      </span>
                                      {obsCoord && (
                                        <span
                                          style={{
                                            fontSize: '10.5px',
                                            color: 'var(--text-dim, #6d6e71)',
                                            maxWidth: '150px',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                          }}
                                          title={`Observación Coordinador: ${obsCoord}`}
                                        >
                                          Coord: {obsCoord}
                                        </span>
                                      )}
                                    </div>
                                  );
                                }

                                // 3. EN EVALUACIÓN (también para Pendiente en compras)
                                if (est === 'EN EVALUACION' || est === 'EN EVALUACIÓN' || est === 'EN_EVALUACION' || (esCompra && (est === 'PENDIENTE' || est === 'PENDIENTES'))) {
                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                      <span
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-300 dark:bg-purple-950/40 dark:text-purple-300"
                                        title="En revisión técnica por el Coordinador STEAM y cruce con bodega."
                                      >
                                        <Hourglass size={13} className="text-purple-600 dark:text-purple-400" />
                                        <span>En Evaluación</span>
                                      </span>
                                      <span style={{ fontSize: '10.5px', color: '#7b2cbf', fontWeight: 600 }}>
                                        Revisión técnica
                                      </span>
                                    </div>
                                  );
                                }

                                // 4. RECHAZADA
                                if (est === 'RECHAZADO' || est === 'RECHAZADA') {
                                  const textoRechazo =
                                    obsCoord ||
                                    sol.nota_rechazo ||
                                    sol.justificacion_rechazo ||
                                    '';
                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                      <span
                                        className="badge-estado-rechazado"
                                        style={{ cursor: textoRechazo ? 'pointer' : 'default' }}
                                        onClick={() => {
                                          if (textoRechazo) setModalMotivoRechazo({ solicitud: sol, motivo: textoRechazo });
                                        }}
                                        title={textoRechazo ? `Motivo: ${textoRechazo} (Click para leer completo)` : 'Solicitud no autorizada por Coordinación'}
                                      >
                                        <XCircle size={13} />
                                        <span>Rechazada</span>
                                        {textoRechazo && <Info size={11} style={{ marginLeft: '2px', opacity: 0.9 }} />}
                                      </span>
                                      {textoRechazo ? (
                                        <button
                                          type="button"
                                          onClick={() => setModalMotivoRechazo({ solicitud: sol, motivo: textoRechazo })}
                                          style={{
                                            background: 'none',
                                            border: 'none',
                                            padding: '1px 4px',
                                            color: '#ef4444',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            maxWidth: '150px',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                            cursor: 'pointer',
                                            textDecoration: 'underline dotted',
                                            lineHeight: 1.2,
                                          }}
                                          title={`Motivo: ${textoRechazo} (Click para ver completo)`}
                                        >
                                          Motivo: {textoRechazo}
                                        </button>
                                      ) : (
                                        <span style={{ fontSize: '10.5px', color: 'var(--text-dim, #94a3b8)', fontStyle: 'italic' }}>
                                          Sin motivo registrado
                                        </span>
                                      )}
                                    </div>
                                  );
                                }

                                // 5. SOLICITADA / PENDIENTE (Préstamos / Consumibles)
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                    <span
                                      className="badge-estado-pendiente"
                                      title="Solicitud radicada, pendiente de revisión por el Coordinador."
                                    >
                                      <Hourglass size={13} />
                                      <span>Solicitada</span>
                                    </span>
                                    <span style={{ fontSize: '10.5px', color: '#b45309', fontWeight: 600 }}>
                                      Pendiente Coord.
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Paginación de 5 en 5 */}
            {filteredSolicitudes.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderTop: '1px solid var(--line)',
                  fontSize: '12.5px',
                  color: 'var(--text-dim)',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  Mostrando{' '}
                  <strong style={{ color: 'var(--text-h)' }}>
                    {filteredSolicitudes.length === 0 ? 0 : (currentSolicitudesPage - 1) * SOLICITUDES_PER_PAGE + 1}
                  </strong>{' '}
                  -{' '}
                  <strong style={{ color: 'var(--text-h)' }}>
                    {Math.min(currentSolicitudesPage * SOLICITUDES_PER_PAGE, filteredSolicitudes.length)}
                  </strong>{' '}
                  de <strong style={{ color: 'var(--text-h)' }}>{filteredSolicitudes.length}</strong> solicitudes
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-dim)' }}>
                    <span>Filas:</span>
                    <select
                      value={solicitudesPerPage}
                      onChange={(e) => {
                        setSolicitudesPerPage(Number(e.target.value));
                        setSolicitudesPage(1);
                      }}
                      style={{
                        padding: '2px 8px',
                        fontSize: '12px',
                        borderRadius: '6px',
                        border: '1px solid var(--line)',
                        background: 'var(--bg-input, #fff)',
                        color: 'var(--text)',
                        cursor: 'pointer',
                        outline: 'none',
                      }}
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={99999}>Todos</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn small ghost"
                      disabled={currentSolicitudesPage <= 1}
                      onClick={() => setSolicitudesPage((p) => Math.max(1, p - 1))}
                      style={{ padding: '3px 10px', fontSize: '12px', cursor: currentSolicitudesPage <= 1 ? 'not-allowed' : 'pointer' }}
                    >
                      ← Anterior
                    </button>

                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--text)', padding: '0 4px', fontSize: '12px' }}>
                    <span className="pagination-active-pill">{currentSolicitudesPage}</span>
                    <span style={{ color: 'var(--text-dim)' }}>de {totalSolicitudesPages}</span>
                  </span>

                  <button
                    type="button"
                    className="btn small ghost"
                    disabled={currentSolicitudesPage >= totalSolicitudesPages}
                    onClick={() =>
                      setSolicitudesPage((p) =>
                        Math.min(totalSolicitudesPages, p + 1)
                      )
                    }
                    style={{
                      padding: '3px 10px',
                      fontSize: '12px',
                      cursor:
                        currentSolicitudesPage >= totalSolicitudesPages
                          ? 'not-allowed'
                          : 'pointer',
                    }}
                  >
                    Siguiente →
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        </section>
      )}

      {/* MODAL DETALLE DE ACTIVO (CONSULTA / SOLO LECTURA) */}
      {modalDetalleOpen && activoSeleccionado && (
        <ModalDetalleActivo
          isOpen={modalDetalleOpen}
          onClose={() => setModalDetalleOpen(false)}
          item={activoSeleccionado}
          activo={activoSeleccionado}
          readOnly={true}
          onOpenQR={(it) => {
            setModalDetalleOpen(false);
            handleVerQR(it || activoSeleccionado);
          }}
        />
      )}

      {/* MODAL QR */}
      {modalQROpen && itemParaQR && (
        <ModalQR
          activo={itemParaQR}
          item={itemParaQR}
          onClose={() => {
            setModalQROpen(false);
            setItemParaQR(null);
          }}
          onBack={() => {
            setModalQROpen(false);
            if (activoSeleccionado) {
              setModalDetalleOpen(true);
            }
          }}
        />
      )}

      {/* MODAL SOLICITUD DE MATERIAL O EQUIPO */}
      {modalSolicitudOpen && (
        <ModalSolicitudMaterial
          isOpen={modalSolicitudOpen}
          onClose={() => setModalSolicitudOpen(false)}
          currentUser={currentUser}
          items={items}
          sedes={sedesList}
          proyectos={proyectosList}
          onSolicitudCreated={(nuevaSol) => {
            if (nuevaSol) {
              const normalized = esCompraSolicitud(nuevaSol) ? normalizeCompraParaPanel(nuevaSol) : nuevaSol;
              setSolicitudes((prev) => [normalized, ...prev.filter((s) => String(s.id) !== String(normalized.id))]);
            }
            setActiveTab('solicitudes');
            setSolicitudesPage(1);
            fetchSolicitudes({ silent: true });
          }}
          showSuccess={showSuccess}
          showError={showError}
        />
      )}

      {/* MODAL DETALLE DE MOTIVO DE RECHAZO */}
      {modalMotivoRechazo && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(2, 6, 23, 0.75)',
            backdropFilter: 'blur(6px)',
            padding: '16px',
          }}
          onClick={() => setModalMotivoRechazo(null)}
        >
          <div
            style={{
              backgroundColor: 'var(--surface, #1e293b)',
              borderRadius: '16px',
              border: '1px solid var(--line, #334155)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              maxWidth: '460px',
              width: '100%',
              overflow: 'hidden',
              color: 'var(--text, #f8fafc)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: '1px solid var(--line, #334155)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ef4444',
                  }}
                >
                  <XCircle size={20} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
                    Motivo del Rechazo
                  </h4>
                  <span style={{ fontSize: '11px', color: 'var(--text-dim, #94a3b8)' }}>
                    Retroalimentación registrada por Administración
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMotivoRechazo(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-dim, #94a3b8)',
                  cursor: 'pointer',
                  fontSize: '18px',
                  padding: '4px',
                  lineHeight: 1,
                }}
                title="Cerrar"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '12px',
                  paddingBottom: '8px',
                  borderBottom: '1px solid var(--line, #334155)',
                }}
              >
                <span style={{ color: 'var(--text-dim, #94a3b8)' }}>Sede solicitante:</span>
                <span style={{ fontWeight: 600 }}>{modalMotivoRechazo.solicitud?.sede || 'Medellín'}</span>
              </div>

              {modalMotivoRechazo.solicitud?.motivo && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    fontSize: '12px',
                  }}
                >
                  <span style={{ color: 'var(--text-dim, #94a3b8)' }}>Propósito original de la solicitud:</span>
                  <span style={{ fontStyle: 'italic', color: 'var(--text, #f8fafc)' }}>
                    "{modalMotivoRechazo.solicitud.motivo}"
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#ef4444' }}>
                  Nota / Justificación del Administrador:
                </label>
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                    border: '1.5px solid rgba(239, 68, 68, 0.3)',
                    fontSize: '13px',
                    lineHeight: 1.5,
                    color: 'var(--text, #f8fafc)',
                    whiteSpace: 'pre-wrap',
                    maxHeight: '180px',
                    overflowY: 'auto',
                  }}
                >
                  {modalMotivoRechazo.motivo}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div
              style={{
                padding: '12px 20px',
                borderTop: '1px solid var(--line, #334155)',
                backgroundColor: 'var(--surface-2, #0b1320)',
                display: 'flex',
                justifyContent: 'flex-end',
              }}
            >
              <button
                type="button"
                onClick={() => setModalMotivoRechazo(null)}
                className="btn"
                style={{
                  padding: '6px 16px',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: '#84CC16',
                  color: '#020617',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
