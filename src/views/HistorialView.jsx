
import { useState, useMemo, useEffect } from 'react';
import { fmtDate, isOverdue, toLocalDateKey } from '../data/initialData';
import { useAuth } from '../context/AuthContext';
import BarraFiltrosHistorial from '../components/historial/BarraFiltrosHistorial';
import DetalleMovimientoModal from '../components/modals/DetalleMovimientoModal';
import ModuleConnectionState from '../components/common/ModuleConnectionState';
import { supabase } from '../services/supabase';
import inventoryApi from '../services/inventoryApi';
import { exportarHistorialExcelFMO } from '../services/excelExportService';
import {
  Eye,
  X,
  History,
  User,
  MapPin,
  Package,
  FileText,
  Clock,
  ArrowRight,
  ShieldCheck,
  FileSpreadsheet,
  ShoppingCart,
  Zap,
  Store,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  ArrowDownToLine,
  Pencil,
  AlertTriangle,
  Trash2,
} from 'lucide-react';

export { BarraFiltrosHistorial };

export const formatReferencia = (val) => {
  if (!val || val === 'N/A' || val === '—') return null;
  const s = String(val).trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(s)) {
    return s.slice(0, 8).toUpperCase();
  }
  if (/^SC-[0-9a-f]{8}-[0-9a-f]{4}/i.test(s)) {
    return `SC-${s.replace(/^SC-/i, '').slice(0, 8).toUpperCase()}`;
  }
  return s;
};

export const isComprasMovement = (m) => {
  const t = String(m?.tipo || m?.type || '').toLowerCase();
  if (t.includes('compra')) return true;
  const ref = String(m?.id_referencia || m?.itemId || '').toUpperCase();
  if (ref.startsWith('SC-')) return true;
  const mot = String(m?.motivo || m?.detalles || '').toLowerCase();
  return mot.includes('compra') || mot.includes('adquisición') || mot.includes('adquisicion');
};

export const isElectronicaMovement = (m) => {
  const ref = String(m?.id_referencia || m?.itemId || '').toUpperCase();
  if (ref.startsWith('ELE-')) return true;
  const nom = String(m?.itemName || m?.elemento || '').toLowerCase();
  const mot = String(m?.motivo || m?.detalles || '').toLowerCase();
  const t = String(m?.tipo || m?.type || '').toLowerCase();
  return nom.includes('electrónica') || nom.includes('electronica') || mot.includes('electrónica') || mot.includes('electronica') || t.includes('electronica');
};

export const isProveedorMovement = (m) => {
  const nom = String(m?.itemName || m?.elemento || '').toLowerCase();
  const mot = String(m?.motivo || m?.detalles || '').toLowerCase();
  const t = String(m?.tipo || m?.type || '').toLowerCase();
  return t.includes('proveedor') || nom.includes('proveedor') || mot.includes('proveedor');
};

/**
 * Determina de forma estricta si un movimiento de auditoría fue ejecutado por el usuario actual
 * (utilizado para aislar la privacidad del rol Coordinador y evitar fugas de registros globales).
 */
export const esMovimientoDeCoordinador = (m, user) => {
  if (!m || !user) return false;
  const nombreNorm = (user.nombre || user.nombre_completo || user.name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const docNorm = String(user.documento || '').trim();
  const idNorm = String(user.id || '').trim();
  const emailNorm = String(user.email || '').toLowerCase().trim();

  const resp = String(m.person || m.responsable || m.responsable_nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const docResp = String(m.documento_responsable || m.documento || '').trim();
  const usuarioIdResp = String(m.usuario_id || '').trim();
  const mot = String(m.motivo || m.detalles || '').toLowerCase();

  // 1. Coincidencia por documento del ejecutor
  if (docNorm && docResp && docNorm === docResp) return true;

  // 2. Coincidencia por UUID de usuario
  if (idNorm && usuarioIdResp && idNorm === usuarioIdResp) return true;

  // 3. Coincidencia por nombre (ej. "Santiago Galeano (Coordinador)", "Santiago Galeano")
  if (nombreNorm && resp) {
    if (resp.includes(nombreNorm) || nombreNorm.includes(resp)) return true;
    const partes = nombreNorm.split(' ').filter((p) => p.length >= 3);
    if (partes.length >= 2 && partes.every((p) => resp.includes(p))) return true;
  }

  // 4. Coincidencia por correo en detalles o responsable
  if (emailNorm && (resp.includes(emailNorm) || mot.includes(emailNorm))) return true;

  return false;
};

function formatHistorialItem(h) {
  if (!h) return null;
  const rawTipo = String(h.type || h.tipo || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  let mappedType = rawTipo;
  if (rawTipo.includes('solicitud') && rawTipo.includes('compra')) mappedType = 'solicitud_compra';
  else if (rawTipo.includes('compra') && rawTipo.includes('aproba')) mappedType = 'compra_aprobada';
  else if (rawTipo.includes('compra') && rawTipo.includes('rechaz')) mappedType = 'compra_rechazada';
  else if (rawTipo.includes('compra') && rawTipo.includes('registra')) mappedType = 'compra_registrada';
  else if (rawTipo.includes('ingreso') && rawTipo.includes('compra')) mappedType = 'ingreso_compra';
  else if (rawTipo.includes('proveedor')) {
    if (rawTipo.includes('elimin') || rawTipo.includes('baja') || rawTipo.includes('borr')) mappedType = 'proveedor_eliminado';
    else if (rawTipo.includes('edit') || rawTipo.includes('actualiz') || rawTipo.includes('modific')) mappedType = 'proveedor_editado';
    else mappedType = 'proveedor_agregado';
  }
  else if (rawTipo.includes('cambio') && rawTipo.includes('rol')) mappedType = 'cambio_rol';
  else if (rawTipo.includes('coordinador')) mappedType = 'usuario_coordinador';
  else if (rawTipo.includes('devolu') || rawTipo.includes('retorn')) mappedType = 'devolucion';
  else if (rawTipo.includes('presta') || rawTipo.includes('prst') || rawTipo.includes('loan')) mappedType = 'prestamo';
  else if (rawTipo.includes('entreg') || rawTipo.includes('salida') || rawTipo.includes('despacho')) mappedType = 'entrega';
  else if (rawTipo.includes('baja') || rawTipo.includes('descarte') || rawTipo.includes('retiro')) mappedType = 'baja';
  else if (rawTipo.includes('actualiz') || rawTipo.includes('modific') || rawTipo.includes('edit') || rawTipo.includes('update')) mappedType = 'actualizacion';
  else if (rawTipo.includes('ingres') || rawTipo.includes('alta') || rawTipo.includes('creac') || rawTipo.includes('nuevo')) mappedType = 'ingreso';
  else if (rawTipo.includes('elimin') || rawTipo.includes('borr') || rawTipo.includes('delete')) mappedType = 'eliminacion';

  const finalId = String(h.id_referencia || h.itemId || h.codigo || h.placa || h.placa_o_id || '').trim();
  const finalName = h.elemento || h.itemName || h.elemento_nombre || (finalId ? `Activo (${finalId})` : 'Material / Registro');
  const finalMotivo = h.motivo || h.motive || h.detalles || 'Movimiento registrado';
  const rawFecha = h.fecha || h.fullDate || h.created_at || h.date || new Date().toISOString();
  const dateStr = toLocalDateKey(rawFecha) || toLocalDateKey(new Date());

  return {
    id: h.id ? (String(h.id).startsWith('mov-hist-') ? h.id : `mov-hist-${h.id}`) : `mov-hist-${Date.now()}`,
    dbId: Number(h.dbId || h.id) || Date.now(),
    type: mappedType,
    tipo: h.tipo || mappedType,
    itemId: finalId,
    id_referencia: finalId,
    itemName: finalName,
    elemento: finalName,
    qty: Number(h.qty ?? h.cantidad ?? 1),
    cantidad: Number(h.qty ?? h.cantidad ?? 1),
    unitCodes: finalId ? [finalId] : (h.unitCodes || []),
    person: h.person || h.responsable || 'Administrador',
    responsable: h.responsable || h.person || 'Administrador',
    sede: h.sede || 'Medellín',
    motivo: finalMotivo,
    motive: finalMotivo,
    detalles: finalMotivo,
    date: dateStr,
    fecha: rawFecha,
    fullDate: rawFecha,
    status: h.status || 'cerrado',
  };
}

export default function HistorialView({
  movements = [],
  loading: parentLoading = false,
  error = null,
  isRetryingOrSlow = false,
  onRetry,
}) {
  const { currentUser, isUsuario, isOperador, isSupervisor, isCoordinador: authIsCoordinador, authLoading } = useAuth();
  const isCoordinador = Boolean(authIsCoordinador || currentUser?.rol === 'coordinador');
  const [loading, setLoading] = useState(true);

  const [filterType, setFiltroTipo] = useState('TODOS');
  const setFilterType = setFiltroTipo; // 'todos' | 'prestamo' | 'entrega' | 'devolucion' | 'baja'
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [movimientoSeleccionado, setMovimientoSeleccionado] = useState(null);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const ITEMS_PER_PAGE = itemsPerPage;

  // Si el usuario es Coordinador, inicializar exclusivamente con movimientos propios para evitar destello global
  const [historial, setHistorial] = useState(() => {
    if (!Array.isArray(movements)) return [];
    if (isCoordinador) {
      return movements.filter((m) => esMovimientoDeCoordinador(m, currentUser));
    }
    return movements;
  });

  useEffect(() => {
    if (Array.isArray(movements) && movements.length > 0) {
      const movsToAdd = isCoordinador
        ? movements.filter((m) => esMovimientoDeCoordinador(m, currentUser))
        : movements;
      if (movsToAdd.length > 0) {
        setHistorial((prev) => {
          const propKeys = new Set(movsToAdd.map((m) => String(m.id || m.dbId)));
          const localesNuevos = prev.filter((p) => !propKeys.has(String(p.id || p.dbId)));
          return [...localesNuevos, ...movsToAdd];
        });
      }
    }
  }, [movements, isCoordinador, currentUser]);

  // Suscripción al evento custom interno siga:historial_nuevo para refresco reactivo instantáneo
  useEffect(() => {
    const handleHistorialNuevo = (ev) => {
      const nuevo = ev?.detail;
      if (nuevo) {
        // En rol Coordinador, omitir si la acción no pertenece a este usuario
        if (isCoordinador && !esMovimientoDeCoordinador(nuevo, currentUser)) {
          return;
        }
        const nuevoMovimiento = formatHistorialItem(nuevo);
        setHistorial((prev) => {
          const exists = prev.some(
            (m) =>
              String(m.id) === String(nuevoMovimiento.id) ||
              (m.dbId && String(m.dbId) === String(nuevoMovimiento.dbId))
          );
          if (exists) {
            // Ya estaba (p. ej. registrado por el backend): actualizar su detalle, no duplicar
            return prev.map((m) =>
              String(m.id) === String(nuevoMovimiento.id) ||
              (m.dbId && String(m.dbId) === String(nuevoMovimiento.dbId))
                ? { ...m, ...nuevoMovimiento }
                : m
            );
          }
          return [nuevoMovimiento, ...prev];
        });
      }
    };
    window.addEventListener('siga:historial_nuevo', handleHistorialNuevo);
    return () => window.removeEventListener('siga:historial_nuevo', handleHistorialNuevo);
  }, [isCoordinador, currentUser]);

  const fetchHistorial = async () => {
    setLoading(true);
    try {
      if (supabase) {
        let query = supabase
          .from('historial_movimientos')
          .select('*');

        // Filtrado directo en consulta para rol Coordinador (evita destellos de auditoría global)
        if (isCoordinador && currentUser) {
          const doc = String(currentUser.documento || '').trim();
          const nom = (currentUser.nombre || currentUser.nombre_completo || '').trim();
          if (doc && nom) {
            query = query.or(`documento_responsable.eq.${doc},responsable.ilike.%${nom}%`);
          } else if (nom) {
            query = query.ilike('responsable', `%${nom}%`);
          } else if (doc) {
            query = query.eq('documento_responsable', doc);
          }
        }

        query = query.order('fecha', { ascending: false });
        const { data, error } = await query;
        if (!error && Array.isArray(data)) {
          const mapped = data.map(formatHistorialItem);
          const filtered = isCoordinador
            ? mapped.filter((m) => esMovimientoDeCoordinador(m, currentUser))
            : mapped;
          setHistorial(filtered);
          return;
        }
      }
      const apiData = await inventoryApi.getHistorial();
      if (Array.isArray(apiData) && apiData.length > 0) {
        const mapped = apiData.map(formatHistorialItem);
        const filtered = isCoordinador
          ? mapped.filter((m) => esMovimientoDeCoordinador(m, currentUser))
          : mapped;
        setHistorial(filtered);
      }
    } catch (err) {
      console.warn('Aviso al cargar historial:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Si la autenticación aún está resolviendo el rol o usuario, esperar
    if (authLoading) return;

    // Carga inicial
    fetchHistorial();

    // Suscripción en vivo por WebSocket a historial_movimientos
    let canalHistorial = null;
    try {
      if (supabase) {
        canalHistorial = supabase
          .channel('cambios-historial-realtime')
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'historial_movimientos',
            },
            (payload) => {
              const nuevo = payload.new;
              if (nuevo) {
                // En rol Coordinador, ignorar eventos de auditoría ejecutados por otros usuarios
                if (isCoordinador && !esMovimientoDeCoordinador(nuevo, currentUser)) {
                  return;
                }
                const nuevoMovimiento = formatHistorialItem(nuevo);
                // Insertar al inicio de la lista de estado para que aparezca arriba de inmediato
                setHistorial((prev) => {
                  const exists = prev.some(
                    (m) =>
                      String(m.id) === String(nuevoMovimiento.id) ||
                      (m.dbId && String(m.dbId) === String(nuevoMovimiento.dbId))
                  );
                  if (exists) return prev;
                  return [nuevoMovimiento, ...prev];
                });
              }
            }
          )
          .subscribe();
      }
    } catch (err) {
      console.warn('Error configurando canal Realtime en HistorialView:', err);
    }

    // Limpieza al desmontar el componente
    return () => {
      if (canalHistorial && supabase) {
        supabase.removeChannel(canalHistorial);
      }
    };
  }, [authLoading, isCoordinador, currentUser]);

  const typeLabel = {
    ingreso: 'Ingreso',
    prestamo: 'Préstamo',
    entrega: 'Entrega / Salida',
    baja: 'Baja',
    devolucion: 'Devolución',
    actualizacion: 'Actualización',
    eliminacion: 'Eliminación',
  };

  const typePillClass = {
    ingreso: 'ok',
    prestamo: 'prestado',
    entrega: 'default',
    baja: 'low',
    devolucion: 'ok',
    actualizacion: 'default',
    eliminacion: 'low',
  };

  // Helper de badge y estilos de auditoría según el tipo de movimiento
  const getTypeBadge = (norm, m = null) => {
    switch (norm) {
      case 'solicitud_compra':
        return {
          label: 'Solicitud de Compra',
          icon: '🛒',
          badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300 dark:border-purple-700/60',
        };
      case 'compra_aprobada':
        return {
          label: 'Compra Aprobada',
          icon: '✅',
          badgeClass: 'bg-lime-100 text-emerald-900 dark:bg-lime-950/70 dark:text-lime-300 border-lime-400 dark:border-lime-700/60',
        };
      case 'compra_rechazada':
        return {
          label: 'Compra Rechazada',
          icon: '❌',
          badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
        };
      case 'compra_registrada':
        return {
          label: 'Compra Registrada',
          icon: '🧾',
          badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
        };
      case 'ingreso_compra':
        return {
          label: 'Ingreso desde Compra',
          icon: '📥',
          badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border-teal-300 dark:border-teal-700/60',
        };
      case 'proveedor_agregado':
        return {
          label: 'Proveedor Agregado',
          icon: '🏪',
          badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
        };
      case 'proveedor_editado':
        return {
          label: 'Proveedor Editado',
          icon: '🏪',
          badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
        };
      case 'proveedor_eliminado':
        return {
          label: 'Proveedor Eliminado',
          icon: '🏪',
          badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
        };
      case 'cambio_rol':
        return {
          label: 'Cambio de Rol',
          icon: '🛡️',
          badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/60',
        };
      case 'usuario_coordinador':
        return {
          label: 'Usuario Coordinador Creado',
          icon: '👤',
          badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border-blue-300 dark:border-blue-700/60',
        };
      case 'ingreso':
        return {
          label: 'Ingreso',
          icon: '📥',
          badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
        };
      case 'actualizacion':
        return {
          label: 'Actualización',
          icon: '✏️',
          badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
        };
      case 'baja':
        return {
          label: 'Baja',
          icon: '⚠️',
          badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
        };
      case 'eliminacion':
        return {
          label: 'Eliminación',
          icon: '🗑️',
          badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border-red-300 dark:border-red-700/60',
        };
      case 'prestamo':
        return {
          label: 'Préstamo',
          icon: '🔄',
          badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
        };
      case 'entrega':
        return {
          label: 'Entrega / Salida',
          icon: '📦',
          badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300 dark:border-purple-700/60',
        };
      case 'devolucion':
        return {
          label: 'Devolución',
          icon: '↩️',
          badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border-teal-300 dark:border-teal-700/60',
        };
      default:
        return {
          label: m?.tipo || 'Movimiento',
          icon: '📋',
          badgeClass: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700',
        };
    }
  };

  // Normalizador de tipo para filtros y etiquetas unificadas
  const normalizeType = (m) => {
    const raw = String(m?.type || m?.tipo || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    if (raw.includes('solicitud') && raw.includes('compra')) return 'solicitud_compra';
    if (raw.includes('compra') && raw.includes('aproba')) return 'compra_aprobada';
    if (raw.includes('compra') && raw.includes('rechaz')) return 'compra_rechazada';
    if (raw.includes('compra') && raw.includes('registra')) return 'compra_registrada';
    if (raw.includes('ingreso') && raw.includes('compra')) return 'ingreso_compra';
    if (raw.includes('proveedor')) {
      if (raw.includes('elimin') || raw.includes('baja') || raw.includes('borr')) return 'proveedor_eliminado';
      if (raw.includes('edit') || raw.includes('actualiz') || raw.includes('modific')) return 'proveedor_editado';
      return 'proveedor_agregado';
    }
    if (raw.includes('cambio') && raw.includes('rol')) return 'cambio_rol';
    if (raw.includes('coordinador')) return 'usuario_coordinador';
    if (raw.includes('devolu') || raw.includes('retorn')) return 'devolucion';
    if (raw.includes('actualiz') || raw.includes('edit') || raw.includes('modific') || raw.includes('update')) return 'actualizacion';
    if (raw.includes('presta') || raw.includes('prst') || raw.includes('loan')) return 'prestamo';
    if (raw.includes('entreg') || raw.includes('salida') || raw.includes('despacho')) return 'entrega';
    if (raw.includes('baja') || raw.includes('descarte') || raw.includes('retiro')) return 'baja';
    if (raw.includes('ingres') || raw.includes('alta') || raw.includes('creac') || raw.includes('nuevo')) return 'ingreso';
    if (raw.includes('elimin') || raw.includes('borr') || raw.includes('delete')) return 'eliminacion';
    return raw;
  };

  // 1. Filtrado de movimientos base según el rol activo
  const userMovements = useMemo(() => {
    // Rol Coordinador: aislamiento estricto de auditoría (únicamente sus propias acciones)
    if (isCoordinador) {
      return (historial || []).filter((m) => esMovimientoDeCoordinador(m, currentUser));
    }

    // Supervisor y Admin tienen auditoría cronológica global de todas las sedes
    if (!isUsuario && !isOperador) {
      return historial;
    }

    const nombreNorm = (currentUser?.nombre || currentUser?.nombre_completo || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    const docNorm = String(currentUser?.documento || '').trim();
    const sedeNorm = String(currentUser?.sede || currentUser?.ubicacion || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    // Rol Operador: movimientos correspondientes a su sede o a sus custodias operativas
    if (isOperador) {
      return historial.filter((m) => {
        const mSede = String(m.sede || m.ubicacion || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();
        const resp = String(m.person || m.responsable || m.responsable_recibe || m.solicitante || m.custodio || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();

        const matchSede = Boolean(sedeNorm && (mSede.includes(sedeNorm) || sedeNorm.includes(mSede)));
        const matchName = Boolean(nombreNorm && (resp.includes(nombreNorm) || nombreNorm.includes(resp)));
        const matchDoc = Boolean(docNorm && resp.includes(docNorm));

        return matchSede || matchName || matchDoc;
      });
    }

    // Rol Usuario regular: solo sus propios movimientos personales
    return historial.filter((m) => {
      const normT = normalizeType(m);
      if (normT === 'ingreso' || normT === 'actualizacion') return false;

      const resp = String(m.person || m.responsable || m.responsable_recibe || m.solicitante || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

      const matchName = Boolean(nombreNorm && (resp.includes(nombreNorm) || nombreNorm.includes(resp)));
      const matchDoc = Boolean(docNorm && resp.includes(docNorm));

      return matchName || matchDoc;
    });
  }, [historial, isCoordinador, isUsuario, isOperador, currentUser]);

  // Conteos dinámicos por tipo basados en los movimientos visibles del usuario
  const countPrestamos = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'prestamo').length, [userMovements]);
  const countEntregas = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'entrega').length, [userMovements]);
  const countDevoluciones = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'devolucion').length, [userMovements]);
  const countBajas = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'baja').length, [userMovements]);
  const countIngresos = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'ingreso' || normalizeType(m) === 'ingreso_compra').length, [userMovements]);
  const countActualizaciones = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'actualizacion' || normalizeType(m) === 'cambio_rol').length, [userMovements]);
  const countEliminaciones = useMemo(() => (userMovements || []).filter((m) => normalizeType(m) === 'eliminacion' || normalizeType(m) === 'proveedor_eliminado').length, [userMovements]);
  const countCompras = useMemo(() => (userMovements || []).filter(isComprasMovement).length, [userMovements]);
  const countElectronica = useMemo(() => (userMovements || []).filter(isElectronicaMovement).length, [userMovements]);
  const countProveedores = useMemo(() => (userMovements || []).filter(isProveedorMovement).length, [userMovements]);

  // Filtrado de movimientos según tipo de movimiento y rango de fechas (Desde - Hasta)
  const filteredList = useMemo(() => {
    return (userMovements || []).filter((m) => {
      // 1. Filtro por tipo de movimiento
      if (filterType && filterType.toUpperCase() !== 'TODOS') {
        const norm = normalizeType(m);
        const fNorm = filterType.toLowerCase().trim();
        if (fNorm === 'compras') {
          if (!isComprasMovement(m)) return false;
        } else if (fNorm === 'electronica') {
          if (!isElectronicaMovement(m)) return false;
        } else if (fNorm === 'proveedores' || fNorm === 'proveedor') {
          if (!isProveedorMovement(m)) return false;
        } else {
          const match =
            norm === fNorm ||
            (fNorm.includes('presta') && norm === 'prestamo') ||
            (fNorm.includes('entreg') && norm === 'entrega') ||
            (fNorm.includes('devolu') && norm === 'devolucion') ||
            (fNorm.includes('ingres') && (norm === 'ingreso' || norm === 'ingreso_compra')) ||
            (fNorm.includes('actualiz') && (norm === 'actualizacion' || norm === 'cambio_rol')) ||
            (fNorm.includes('baja') && norm === 'baja') ||
            (fNorm.includes('elimin') && (norm === 'eliminacion' || norm === 'proveedor_eliminado'));
          if (!match) return false;
        }
      }

      // 2. Filtro por rango de fechas en hora local Colombia (YYYY-MM-DD, incluye todo el día hasta 23:59:59)
      if (fechaDesde || fechaHasta) {
        const [desdeKey, hastaKey] =
          fechaDesde && fechaHasta && fechaDesde > fechaHasta
            ? [fechaHasta, fechaDesde]
            : [fechaDesde, fechaHasta];
        const itemLocalKey = toLocalDateKey(m.fecha || m.fullDate || m.created_at || m.date);
        if (!itemLocalKey) return false;

        if (desdeKey && itemLocalKey < desdeKey) {
          return false;
        }
        if (hastaKey && itemLocalKey > hastaKey) {
          return false;
        }
      }

      return true;
    });
  }, [userMovements, filterType, fechaDesde, fechaHasta]);

  // Resetear a página 1 cuando cambia el rango de fechas o el tipo
  useEffect(() => {
    setCurrentPage(1);
  }, [fechaDesde, fechaHasta, filterType]);

  const handleResetFechas = () => {
    setFechaDesde('');
    setFechaHasta('');
    setCurrentPage(1);
  };

  const handleExportarExcel = async () => {
    try {
      setExportandoExcel(true);
      await exportarHistorialExcelFMO(filteredList);
    } catch (err) {
      console.error('Error al exportar historial a Excel:', err);
      alert('No se pudo generar el reporte Excel del historial.');
    } finally {
      setExportandoExcel(false);
    }
  };

  // Paginación
  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));
  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredList.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredList, currentPage, ITEMS_PER_PAGE]);

  const handleFilterChange = (type) => {
    setFilterType(type);
    setCurrentPage(1);
  };

  return (
    <div className="historial-view">
      <section>
        <div className="section-header" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          {isCoordinador ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight" style={{ margin: 0 }}>
                  Mi Historial de Gestión
                </h1>
                <span className="pill default">
                  {userMovements.length} transacciones registradas
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1" style={{ margin: '4px 0 0 0' }}>
                Registro cronológico de tus evaluaciones, aprobaciones, compras y proveedores gestionados
              </p>
            </div>
          ) : isUsuario ? (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight" style={{ margin: 0 }}>
                  Mi Historial Personal
                </h1>
                <span className="pill default">
                  {userMovements.length} movimientos registrados
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1" style={{ margin: '4px 0 0 0' }}>
                Registro cronológico de tus solicitudes, equipos en préstamo y materiales entregados.
              </p>
            </div>
          ) : isOperador ? (
            <div>
              <h2>
                <span>Historial de Movimientos de Sede</span>
                <span className="pill default">{userMovements.length} transacciones registradas</span>
              </h2>
              <span className="section-subtitle">
                Registro y trazabilidad de préstamos, salidas y devoluciones correspondientes a tu sede ({currentUser?.sede || 'Asignada'})
              </span>
            </div>
          ) : (
            <div>
              <h2>
                <span>Historial Completo de Movimientos</span>
                <span className="pill default">{userMovements.length} transacciones registradas</span>
              </h2>
              <span className="section-subtitle">
                Auditoría cronológica global de compras, equipos de electrónica, proveedores, préstamos y cambios de estado
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportarExcel}
            disabled={exportandoExcel || filteredList.length === 0}
            className="btn small"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              backgroundColor: '#013a52',
              color: '#ffffff',
              border: '1px solid #013a52',
              borderRadius: '9px',
              padding: '7px 16px',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: (exportandoExcel || filteredList.length === 0) ? 'not-allowed' : 'pointer',
              fontFamily: "'Poppins', sans-serif",
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
            }}
            title="Exportar registros filtrados a libro de cálculo Excel (.xlsx)"
          >
            <FileSpreadsheet size={16} style={{ color: '#abd037' }} />
            <span>{exportandoExcel ? 'Generando Excel...' : 'Exportar a Excel (.xlsx)'}</span>
          </button>
        </div>

        {/* BARRA DE FILTROS POR TIPO DE MOVIMIENTO CON PÍLDORAS */}
        <div className="historial-filter-bar" role="group" aria-label="Filtros por tipo de movimiento">
          {(isCoordinador
            ? [
                { key: 'TODOS', label: 'Ver Todos', count: userMovements.length, icon: LayoutGrid, accent: '#7B2CBF', show: true },
                { key: 'compras', label: 'Gestión de Compras', count: countCompras, icon: ShoppingCart, accent: '#7B2CBF', show: true },
                { key: 'electronica', label: 'Equipos de Electrónica', count: countElectronica, icon: Zap, accent: '#00ABCC', show: countElectronica > 0 },
                { key: 'proveedores', label: 'Proveedores', count: countProveedores, icon: Store, accent: '#D97706', show: countProveedores > 0 },
                { key: 'prestamo', label: 'Préstamos', count: countPrestamos, icon: RefreshCw, accent: '#00ABCC', show: countPrestamos > 0 },
                { key: 'entrega', label: 'Entregas / Salidas', count: countEntregas, icon: Package, accent: '#73479C', show: countEntregas > 0 },
                { key: 'devolucion', label: 'Devoluciones', count: countDevoluciones, icon: RotateCcw, accent: '#16A34A', show: countDevoluciones > 0 },
                { key: 'ingreso', label: 'Ingresos', count: countIngresos, icon: ArrowDownToLine, accent: '#0D9488', show: countIngresos > 0, title: 'Altas, creaciones y nuevos ingresos' },
                { key: 'actualizacion', label: 'Actualizaciones', count: countActualizaciones, icon: Pencil, accent: '#7B2CBF', show: countActualizaciones > 0, title: 'Modificaciones y actualizaciones técnicas' },
                { key: 'baja', label: 'Bajas', count: countBajas, icon: AlertTriangle, accent: '#EF4625', show: countBajas > 0 },
                { key: 'eliminacion', label: 'Eliminaciones', count: countEliminaciones, icon: Trash2, accent: '#DC2626', show: countEliminaciones > 0 },
              ]
            : isUsuario
              ? [
                  { key: 'TODOS', label: 'Ver Todos', count: userMovements.length, icon: LayoutGrid, accent: '#7B2CBF', show: true },
                  { key: 'prestamo', label: 'Mis Préstamos', count: countPrestamos, icon: RefreshCw, accent: '#00ABCC', show: true },
                  { key: 'entrega', label: 'Mis Entregas', count: countEntregas, icon: Package, accent: '#73479C', show: true },
                  { key: 'devolucion', label: 'Mis Devoluciones', count: countDevoluciones, icon: RotateCcw, accent: '#16A34A', show: true },
                ]
              : [
                  { key: 'TODOS', label: 'Ver Todos', count: userMovements.length, icon: LayoutGrid, accent: '#7B2CBF', show: true },
                  { key: 'compras', label: 'Gestión de Compras', count: countCompras, icon: ShoppingCart, accent: '#7B2CBF', show: true },
                  { key: 'electronica', label: 'Equipos de Electrónica', count: countElectronica, icon: Zap, accent: '#00ABCC', show: true },
                  { key: 'proveedores', label: 'Proveedores', count: countProveedores, icon: Store, accent: '#D97706', show: true },
                  { key: 'prestamo', label: 'Préstamos', count: countPrestamos, icon: RefreshCw, accent: '#00ABCC', show: true },
                  { key: 'entrega', label: 'Entregas / Salidas', count: countEntregas, icon: Package, accent: '#73479C', show: true },
                  { key: 'devolucion', label: 'Devoluciones', count: countDevoluciones, icon: RotateCcw, accent: '#16A34A', show: true },
                  { key: 'ingreso', label: 'Ingresos', count: countIngresos, icon: ArrowDownToLine, accent: '#0D9488', show: true, title: 'Altas, creaciones y nuevos ingresos' },
                  { key: 'actualizacion', label: 'Actualizaciones', count: countActualizaciones, icon: Pencil, accent: '#7B2CBF', show: true, title: 'Modificaciones y actualizaciones técnicas' },
                  { key: 'baja', label: 'Bajas', count: countBajas, icon: AlertTriangle, accent: '#EF4625', show: true },
                  { key: 'eliminacion', label: 'Eliminaciones', count: countEliminaciones, icon: Trash2, accent: '#DC2626', show: countEliminaciones > 0 },
                ]
          )
            .filter((pill) => pill.show)
            .map((pill) => {
              const Icon = pill.icon;
              const isActive =
                pill.key === 'TODOS'
                  ? filterType === 'TODOS' || filterType === 'todos'
                  : filterType.toLowerCase() === pill.key;

              return (
                <button
                  key={pill.key}
                  type="button"
                  className={`historial-filter-pill${isActive ? ' active' : ''}`}
                  style={{ '--pill-accent': pill.accent }}
                  aria-pressed={isActive}
                  onClick={() => handleFilterChange(pill.key)}
                  title={pill.title}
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

        {/* BARRA DE FILTROS UNIFICADA: SELECTOR DE TIPO Y RANGO DE FECHAS */}
        <div style={{ marginBottom: '14px' }}>
          <BarraFiltrosHistorial
            filtroTipo={filterType}
            setFiltroTipo={handleFilterChange}
            fechaDesde={fechaDesde}
            setFechaDesde={setFechaDesde}
            fechaHasta={fechaHasta}
            setFechaHasta={setFechaHasta}
            onResetFechas={handleResetFechas}
            totalCount={userMovements.length}
            countPrestamos={countPrestamos}
            countEntregas={countEntregas}
            countDevoluciones={countDevoluciones}
            countIngresos={countIngresos}
            countActualizaciones={countActualizaciones}
            countBajas={countBajas}
            countEliminaciones={countEliminaciones}
            countCompras={countCompras}
            countElectronica={countElectronica}
            countProveedores={countProveedores}
            isUsuario={isUsuario}
            isCoordinador={isCoordinador}
          />
        </div>

        <div className="panel table-responsive" style={{ minHeight: '340px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          {(parentLoading || authLoading || loading) && filteredList.length === 0 ? (
            <ModuleConnectionState
              mode="loading"
              isRetryingOrSlow={isRetryingOrSlow}
              className="border-0 shadow-none"
            />
          ) : error && filteredList.length === 0 ? (
            <ModuleConnectionState
              mode="error"
              onRetry={onRetry || fetchHistorial}
              className="border-0 shadow-none"
            />
          ) : filteredList.length === 0 ? (
            <div className="empty" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span>📋</span> No se encontraron movimientos para el filtro seleccionado.
            </div>
          ) : (
            <table translate="no" className="historial-compact-table" style={{ width: '100%', tableLayout: 'auto' }}>
              <thead>
                <tr>
                  <th style={{ width: '110px', minWidth: '100px' }}>Fecha</th>
                  <th style={{ width: '140px', minWidth: '130px' }}>Tipo</th>
                  <th style={{ minWidth: '220px' }}>Elemento / Material</th>
                  <th style={{ width: '110px', textAlign: 'center' }}>Cant. / Placas</th>
                  {!isUsuario && <th style={{ width: '170px', minWidth: '140px' }}>Responsable / Custodio</th>}
                  <th style={{ width: '120px' }}>Sede</th>
                  <th style={{ minWidth: '150px' }}>Motivo / Proyecto</th>
                  <th style={{ width: '110px' }}>Estado</th>
                  <th style={{ width: '70px', textAlign: 'center' }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {paginatedList.map((m) => {
                  let statusText = 'Cerrado';
                  let statusClass = 'default';
                  const norm = normalizeType(m);

                  if (m.status === 'activo') {
                    if (isOverdue(m)) {
                      statusText = 'Vencido';
                      statusClass = 'vencido';
                    } else {
                      statusText = 'Activo';
                      statusClass = 'prestado';
                    }
                  } else if (norm === 'devolucion') {
                    statusText = 'Completado';
                    statusClass = 'ok';
                  } else if (m.type === 'prestamo' && m.returnedDate) {
                    statusText = `Devuelto (${fmtDate(m.returnedDate)})`;
                    statusClass = 'ok';
                  } else if (m.type === 'entrega') {
                    statusText = 'Consumido';
                    statusClass = 'default';
                  }

                  const qtyHist = Number(m.qty || m.cantidad || 1);
                  const displayUnits =
                    m.unitCodes && m.unitCodes.length > 0 && !m.unitCodes.includes(m.itemId)
                      ? m.unitCodes.join(', ')
                      : `${qtyHist} ${qtyHist === 1 ? 'ud.' : 'uds.'}`;

                  const displayMotivo = m.motivo || m.motive || m.detalles;
                  const badgeInfo = getTypeBadge(norm, m);
                  const refLimpia = formatReferencia(m.itemId || m.id_referencia);

                  return (
                    <tr
                      key={m.id}
                      style={{ height: '48px', cursor: 'pointer' }}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      onClick={() => setMovimientoSeleccionado(m)}
                    >
                      <td className="mono-num" style={{ whiteSpace: 'nowrap', padding: '8px 12px' }}>
                        {fmtDate(m.fecha || m.fullDate || m.created_at || m.date)}
                      </td>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${badgeInfo.badgeClass}`}
                          style={{ fontFamily: "'Poppins', sans-serif" }}
                        >
                          <span>{badgeInfo.icon}</span>
                          <span>{badgeInfo.label}</span>
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <strong style={{ fontSize: '13px', lineHeight: 1.3 }}>{m.itemName}</strong>
                          {refLimpia && (
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontFamily: "'Poppins', sans-serif", letterSpacing: '0.02em', fontWeight: 600 }}>
                              Ref: {refLimpia}
                            </span>
                          )}
                          {(m.motivo || m.motive || m.detalles) && (
                            <p
                              className="text-[11px] text-slate-500 font-normal truncate max-w-sm mt-0.5"
                              style={{ maxWidth: '320px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                              title={m.motivo || m.motive || m.detalles}
                            >
                              {m.motivo || m.motive || m.detalles}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="wrap mono-num" style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <span className="qty-indicator" style={{ padding: '2px 6px', fontSize: '11.5px' }}>
                          {displayUnits}
                        </span>
                      </td>
                      {!isUsuario && (
                        <td style={{ padding: '8px 12px' }}>
                          <span className="person-name" style={{ fontSize: '12.5px' }}>
                            {m.person || m.responsable || '—'}
                          </span>
                        </td>
                      )}
                      <td style={{ padding: '8px 12px' }}>
                        <span className="sede-badge municipal" style={{ padding: '2px 8px', fontSize: '11px' }}>
                          {m.sede || 'Medellín'}
                        </span>
                      </td>
                      <td className="wrap" title={displayMotivo} style={{ padding: '8px 12px', fontSize: '12.5px' }}>
                        {displayMotivo || '—'}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <span className={`pill ${statusClass}`} style={{ padding: '2px 8px', fontSize: '11.5px' }}>
                          {statusText}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn-icon-crud shrink-0"
                          title="Ver detalle de auditoría"
                          onClick={() => setMovimientoSeleccionado(m)}
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            background: 'rgba(59, 130, 246, 0.08)',
                            border: '1px solid rgba(59, 130, 246, 0.25)',
                            color: '#3b82f6',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {/* CONTROLES DE PAGINACIÓN */}
          {filteredList.length > 0 && (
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
                  {filteredList.length === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1}
                </strong>{' '}
                -{' '}
                <strong style={{ color: 'var(--text-h)' }}>
                  {Math.min(currentPage * ITEMS_PER_PAGE, filteredList.length)}
                </strong>{' '}
                de <strong style={{ color: 'var(--text-h)' }}>{filteredList.length}</strong> movimientos
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-dim)' }}>
                  <span>Filas:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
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
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    style={{ padding: '3px 10px', fontSize: '12px', cursor: currentPage <= 1 ? 'not-allowed' : 'pointer' }}
                  >
                    ← Anterior
                  </button>

                <span style={{ fontWeight: 600, color: 'var(--text)', padding: '0 4px', fontSize: '12px' }}>
                  Página {currentPage} de {totalPages}
                </span>

                <button
                  type="button"
                  className="btn small ghost"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '3px 10px', fontSize: '12px', cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer' }}
                >
                  Siguiente →
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      </section>

      {/* =========================================================================
          MODAL DE DETALLE DEL MOVIMIENTO Y AUDITORÍA (OJO / VER)
          ========================================================================= */}
      <DetalleMovimientoModal
        movimiento={movimientoSeleccionado}
        onClose={() => setMovimientoSeleccionado(null)}
      />
    </div>
  );
}


