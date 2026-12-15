import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { Routes, Route } from 'react-router-dom';
import './styles/index.css';

import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';

import ResumenView from './views/ResumenView';
import InventarioView from './views/InventarioView';
import PrestamosView from './views/PrestamosView';
import HistorialView from './views/HistorialView';
import DetalleActivoPublico from './views/DetalleActivoPublico';
import UsuariosView from './views/UsuariosView';
import MiPanelUsuarioView from './views/MiPanelUsuarioView';
import GestionComprasView from './views/GestionComprasView';
import LoginView from './views/LoginView';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoginWelcomeOverlay from './components/auth/LoginWelcomeOverlay';
import DarkModeExperimentalToast from './components/common/DarkModeExperimentalToast';
import ErrorBoundary from './components/common/ErrorBoundary';

import { useAuth } from './context/AuthContext';
import { useSessionGuard } from './hooks/useSessionGuard';
import { today, fmtDate, available, isOverdue } from './data/initialData';
import { SEDES, toLocalDateKey } from './services/mockData';
import inventoryApi from './services/inventoryApi';
import ModalCambiarPassword from './components/modals/ModalCambiarPassword';
import { registrarAuditoria, resolveCurrentUserAuditoria } from './services/historyAuditService';
import { sortItemsByCodigoNatural } from './utils/inventorySortUtils';
import { exportarLibroMaestroExcelFMO } from './services/excelExportService';

function App() {
  // Limpieza automática de cachés heredadas en localStorage (conservar solo sesión y preferencias UI)
  useEffect(() => {
    try {
      [
        'siga_solicitudes_compra',
        'siga_solicitudes_inventario',
        'siga_usuarios',
        'siga_papeleria',
        'siga_proyectos_steam',
        'siga_mobiliario',
      ].forEach((k) => localStorage.removeItem(k));
    } catch (_) { }
  }, []);

  // Observador y control estricto de inactividad de 2 horas e intercepción de sesión
  useSessionGuard();

  // Estado de tema oscuro/claro con persistencia en localStorage (Tema Claro por defecto)
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('siga_theme') || localStorage.getItem('marina_orth_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'light';
  });

  const applyThemeToDom = useCallback((nextTheme) => {
    const root = document.documentElement;
    root.setAttribute('data-theme', nextTheme);
    if (nextTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('siga_theme', nextTheme);
      localStorage.setItem('marina_orth_theme', nextTheme);
    } catch (_) { }
  }, []);

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme, applyThemeToDom]);

  const [showDarkModeToast, setShowDarkModeToast] = useState(false);
  const themeTransitionTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (themeTransitionTimerRef.current) {
        clearTimeout(themeTransitionTimerRef.current);
      }
    };
  }, []);

  const handleToggleTheme = (e) => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';

    const updateThemeState = () => {
      applyThemeToDom(nextTheme);
      setTheme(nextTheme);
      setShowDarkModeToast(nextTheme === 'dark');
    };

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof document === 'undefined' || !document.startViewTransition || prefersReducedMotion) {
      if (typeof document !== 'undefined' && !prefersReducedMotion) {
        const root = document.documentElement;
        root.classList.add('theme-transition');
        if (themeTransitionTimerRef.current) {
          clearTimeout(themeTransitionTimerRef.current);
        }
        themeTransitionTimerRef.current = setTimeout(() => {
          root.classList.remove('theme-transition');
        }, 350);
      }
      updateThemeState();
      return;
    }

    const rect = e?.currentTarget?.getBoundingClientRect?.();
    const hasClientCoords =
      typeof e?.clientX === 'number' &&
      typeof e?.clientY === 'number' &&
      (e.clientX !== 0 || e.clientY !== 0);
    const x = hasClientCoords
      ? e.clientX
      : rect
        ? rect.left + rect.width / 2
        : window.innerWidth / 2;
    const y = hasClientCoords
      ? e.clientY
      : rect
        ? rect.top + rect.height / 2
        : window.innerHeight / 2;

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = document.startViewTransition(() => {
      flushSync(() => {
        updateThemeState();
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 500,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => { });
  };

  const toggleTheme = handleToggleTheme;

  const { currentUser, isAdmin, isSupervisor, isOperador, isUsuario, isCoordinador } = useAuth();
  const [dashboardEntering, setDashboardEntering] = useState(false);

  // Estado simple de navegación para las vistas
  const [currentView, setCurrentView] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.location) {
        const p = new URLSearchParams(window.location.search);
        const tab = p.get('tab');
        const solId = p.get('solicitudId');
        if (tab === 'compras' && (isCoordinador || isAdmin)) {
          return 'compras';
        }
        if (tab === 'entrantes' || tab === 'solicitudes' || solId) {
          return 'prestamos';
        }
      }
    } catch { }
    return 'resumen';
  });

  // Redirigir a 'mi-panel' si el rol activo es 'usuario'
  useEffect(() => {
    if (isUsuario && currentView !== 'mi-panel' && currentView !== 'historial') {
      setCurrentView('mi-panel');
    } else if (!isUsuario && currentView === 'mi-panel') {
      setCurrentView('resumen');
    }
  }, [isUsuario, currentView]);

  // Proteger vista de usuarios: solo accesible para Administradores y Supervisores (Operador, Coordinador y Usuario redirigidos)
  useEffect(() => {
    if (!isAdmin && !isSupervisor && currentView === 'usuarios') {
      setCurrentView(isUsuario ? 'mi-panel' : 'resumen');
    }
    // Proteger prestamos para rol Coordinador (solo tiene acceso a resumen, compras, inventario y historial)
    if (isCoordinador && currentView === 'prestamos') {
      setCurrentView('compras');
    }
  }, [isAdmin, isSupervisor, isCoordinador, isUsuario, currentView]);

  // Parámetros de navegación inicial para transferir filtros desde Resumen
  const [inventarioParams, setInventarioParams] = useState({ tab: 'equipos', stockFilter: 'todos' });
  const [comprasParams, setComprasParams] = useState({ tab: 'todas' });
  const [prestamosParams, setPrestamosParams] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.location) {
        const p = new URLSearchParams(window.location.search);
        const tab = p.get('tab');
        const solId = p.get('solicitudId');
        if (tab === 'compras' || tab === 'entrantes' || tab === 'solicitudes' || solId) {
          return {
            section: tab === 'compras' ? 'compras' : 'solicitudes',
            estado: 'todos',
            solicitudId: solId || null,
          };
        }
      }
    } catch { }
    return { section: 'all', estado: 'todos' };
  });

  const handleNavigateFromSummary = (view, params = {}) => {
    if (view === 'inventario') {
      setInventarioParams({
        tab: params.tab || 'equipos',
        stockFilter: params.stockFilter || 'todos',
      });
    } else if (view === 'prestamos') {
      setPrestamosParams({
        section: params.section || 'all',
        estado: params.estado || 'todos',
        solicitudId: params.solicitudId || null,
      });
    } else if (view === 'compras') {
      setComprasParams({
        tab: params.tab || 'todas',
        solicitudId: params.solicitudId || null,
      });
    }
    setCurrentView(view);
  };

  // Estado de carga, reintento automático y error de la API de Supabase / Backend
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);
  const [isRetryingOrSlow, setIsRetryingOrSlow] = useState(false);
  const fetchAbortRef = useRef(null);
  // Recarga global serializada: nunca se cancela una recarga en curso por otra;
  // las peticiones que llegan mientras tanto se fusionan en una sola recarga posterior.
  const recargaRef = useRef({ enCurso: null, pendiente: null, promesaPendiente: null });
  // Últimos datos recibidos por colección (permite recargar solo lo que cambió)
  const datosCacheRef = useRef(null);

  // Estado del inventario y movimientos (inicializados estrictamente con arreglos vacíos)
  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  // Entregas de consumibles tal como están en remisiones_consumibles / entregas_consumibles
  // (la tabla de Préstamos y Entregas se arma con estos registros, no con el historial)
  const [entregasRegistradas, setEntregasRegistradas] = useState(null);
  const [papeleriaCatalog, setPapeleriaCatalog] = useState([]);
  const [sedesList, setSedesList] = useState([]);

  // Cargar datos reales desde Supabase / PostgreSQL con hasta 3 reintentos automáticos y AbortController.
  // `solo`: colecciones a pedir al servidor (activos, electronica, consumibles, papeleria, prestamos,
  // entregas, remisiones, historial, sedes); el resto se toma de la última carga completa.
  const ejecutarRecarga = useCallback(async ({ silent = false, solo = null } = {}) => {
    // Sin sesión (p. ej. alguien que escanea un QR) no se consulta el inventario completo:
    // el servidor lo exige y respondería 401, lo que enviaría a la pantalla de login.
    try {
      if (!localStorage.getItem('siga_token')) return;
      // Con el cambio de contraseña pendiente el servidor rechaza las consultas: esperar a que se haga
      const usuarioGuardado = JSON.parse(localStorage.getItem('siga_current_user') || 'null');
      if (usuarioGuardado?.debe_cambiar_password) return;
    } catch (_) {
      return;
    }
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    const signal = controller.signal;
    const cache = datosCacheRef.current;
    const necesita = (coleccion) => !cache || !Array.isArray(solo) || solo.includes(coleccion);

    const isTransientError = (err) => {
      if (!err || err.name === 'AbortError') return false;
      const msg = String(err.message || err).toLowerCase();
      return (
        msg.includes('failed to fetch') ||
        msg.includes('networkerror') ||
        msg.includes('load failed') ||
        msg.includes('network request failed') ||
        msg.includes('timeout') ||
        msg.includes('econnreset') ||
        msg.includes('err_network') ||
        err.status === 502 ||
        err.status === 503 ||
        err.status === 504
      );
    };

    const waitMs = (ms) =>
      new Promise((resolve, reject) => {
        if (signal.aborted) {
          const abortErr = new Error('AbortError');
          abortErr.name = 'AbortError';
          reject(abortErr);
          return;
        }
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          clearTimeout(timer);
          const abortErr = new Error('AbortError');
          abortErr.name = 'AbortError';
          reject(abortErr);
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });

    if (!silent) {
      setLoading(true);
      setApiError(null);
      setIsRetryingOrSlow(false);
    }

    const slowTimer = !silent
      ? setTimeout(() => {
        if (fetchAbortRef.current === controller && !signal.aborted) {
          setIsRetryingOrSlow(true);
        }
      }, 3000)
      : null;

    const MAX_ATTEMPTS = silent ? 1 : 3;

    try {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (signal.aborted) return;

        if (attempt > 0) {
          setIsRetryingOrSlow(true);
          await waitMs(3000);
          if (signal.aborted) return;
        }

        try {

          const [activosData, electronicaData, consumiblesData, papeleriaData, prestamosData, entregasData, remisionesData, historialData, sedesData] = await Promise.all([
            !necesita('activos') ? cache.activosData : inventoryApi.getActivos({ signal }),
            !necesita('electronica') ? cache.electronicaData : inventoryApi.getEquiposElectronica({ signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudieron cargar equipos de electrónica:', err.message);
              return [];
            }),
            !necesita('consumibles') ? cache.consumiblesData : inventoryApi.getConsumibles({ signal }),
            !necesita('papeleria') ? cache.papeleriaData : inventoryApi.getPapeleria({ signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudo cargar papelería:', err.message);
              return [];
            }),
            !necesita('prestamos') ? cache.prestamosData : inventoryApi.getPrestamos({ signal }),
            !necesita('entregas') ? cache.entregasData : inventoryApi.getEntregas({ signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudieron cargar entregas de consumibles:', err.message);
              return null;
            }),
            !necesita('remisiones') ? cache.remisionesData : inventoryApi.getRemisiones({ signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudieron cargar remisiones:', err.message);
              return [];
            }),
            !necesita('historial') ? cache.historialData : inventoryApi.getHistorial({}, { signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudo cargar historial de movimientos:', err.message);
              return [];
            }),
            !necesita('sedes') ? cache.sedesData : inventoryApi.getSedes({ signal }).catch((err) => {
              if (signal.aborted || err?.name === 'AbortError') throw err;
              console.warn('Aviso: no se pudieron cargar sedes:', err.message);
              return [];
            }),
          ]);

          if (signal.aborted) return;
          datosCacheRef.current = {
            activosData, electronicaData, consumiblesData, papeleriaData, prestamosData,
            entregasData, remisionesData, historialData, sedesData,
          };

          if (Array.isArray(sedesData) && sedesData.length > 0) {
            const nombresApi = sedesData
              .map((s) => (s.nombre || s || '').trim())
              .filter(Boolean);
            const seen = new Set();
            const deduplicadas = [];
            for (const n of nombresApi) {
              const lower = n.toLowerCase();
              if (!seen.has(lower)) {
                seen.add(lower);
                deduplicadas.push(n);
              }
            }
            setSedesList(deduplicadas);
          }

          const newItems = [];

          // Mapear consumibles directamente desde la base de datos
          if (Array.isArray(consumiblesData)) {
            const customAreas = (() => {
              try { return JSON.parse(localStorage.getItem('siga_custom_areas') || '{}'); } catch { return {}; }
            })();
            consumiblesData.forEach((c) => {
              const disp = Number(c.disponible) || 0;
              const min = Number(c.minimo) ?? 5;
              const isPape = c.categoria === 'Papelería' || c.subtipo === 'papeleria' || String(c.id || '').toLowerCase().startsWith('pape');
              const defaultArea = isPape ? 'TeachLabs' : 'Robótica';
              const savedArea = customAreas[c.id] || customAreas[c.codigo] || customAreas[c.placa];
              // El área guardada en la base de datos manda; la del navegador solo cubre ítems antiguos
              const resolvedArea = c.area_asignada || savedArea || c.area || defaultArea;
              newItems.push({
                id: c.id,
                // ¿Tiene un área guardada? (si no, se muestra el área por defecto del módulo)
                areaExplicita: Boolean(c.area_asignada || savedArea || c.area),
                material: c.material || c.name || '',
                name: c.material || c.name || '',
                categoria: c.categoria || (isPape ? 'Papelería' : 'Robótica'),
                category: c.categoria || (isPape ? 'Papelería' : 'Robótica'),
                area: resolvedArea,
                area_asignada: resolvedArea,
                disponible: disp,
                quantity: disp,
                minimo: min,
                minStock: min,
                ubicacion: c.ubicacion || 'Oficina FMO',
                location: c.ubicacion || 'Oficina FMO',
                ubicacion_estante: c.ubicacion_estante || '',
                descripcion: c.descripcion || c.description || '',
                description: c.descripcion || c.description || '',
                caracteristicas: c.caracteristicas || '',
                estado: c.estado || 'Bueno',
                condicion: c.condicion || 'Nuevo',
                observaciones: c.observaciones || c.notas || '',
                notas: c.observaciones || c.notas || '',
                valor_compra: c.valor_compra ?? null,
                fecha_compra: c.fecha_compra || null,
                fecha_vencimiento_garantia: c.fecha_vencimiento_garantia || null,
                tipo_inventario: c.tipo_inventario || (isPape ? 'papeleria' : 'consumible'),
                imagen_url: c.imagen_url || null,
                itemType: 'consumible',
                dateAdded: c.created_at ? c.created_at.split('T')[0] : today(),
              });
            });
          }

          // Mapear activos directamente desde la base de datos
          if (Array.isArray(activosData)) {
            activosData.forEach((a) => {
              const itemArea = a.area_asignada || a.area || a.programa || 'Nuevas Tecnologías';
              const areaExplicita = Boolean(a.area_asignada || a.area || a.programa);
              const unitObj = {
                areaExplicita,
                id: a.id,
                dbId: a.id,
                code: a.placa,
                placa: a.placa,
                model: a.modelo || a.marca || 'Estándar',
                serial: a.serial || '—',
                sede: a.sede || 'Medellín',
                ubicacion: a.ubicacion || a.sede || 'Medellín',
                ubicacion_estante: a.ubicacion_estante || '',
                status: a.estado === 'En campo' ? 'prestado' : (a.estado || 'disponible').toLowerCase(),
                estado: a.estado || 'Disponible',
                condicion: a.condicion || 'Bueno',
                categoria: a.categoria || a.marca || 'Portátiles',
                responsable: a.custodio || a.responsable || (a.estado === 'En campo' ? 'Custodio Temporal' : 'Bodega Central'),
                area: itemArea,
                area_asignada: itemArea,
                descripcion: a.descripcion || '',
                observaciones: a.observaciones || '',
                proveedor: a.proveedor || '',
                valor_compra: a.valor_compra ?? null,
                fecha_compra: a.fecha_compra || a.fecha_adquisicion || null,
                fecha_vencimiento_garantia: a.fecha_vencimiento_garantia || null,
                en_contabilidad: Boolean(a.en_contabilidad),
                imagen_url: a.imagen_url || null,
              };

              const existingEq = newItems.find(
                (it) =>
                  it &&
                  it.itemType === 'equipo' &&
                  String(it.name ?? '').toLowerCase() === String(a?.nombre ?? '').toLowerCase()
              );

              if (existingEq) {
                existingEq.units.push(unitObj);
              } else {
                newItems.push({
                  id: `eq-${a.id || a.placa}`,
                  dbId: a.id,
                  name: a.nombre,
                  category: a.categoria || a.marca || 'Equipos de Cómputo',
                  categoria: a.categoria || a.marca || 'Portátiles',
                  itemType: 'equipo',
                  location: a.sede ? `Sede ${a.sede}` : 'Bodega Medellín',
                  sede: a.sede || 'Medellín',
                  ubicacion: a.ubicacion || a.sede || 'Medellín',
                  ubicacion_estante: a.ubicacion_estante || '',
                  area: itemArea,
                  area_asignada: itemArea,
                  areaExplicita,
                  descripcion: a.descripcion || '',
                  observaciones: a.observaciones || '',
                  condicion: a.condicion || 'Bueno',
                  proveedor: a.proveedor || '',
                  valor_compra: a.valor_compra ?? null,
                  fecha_compra: a.fecha_compra || a.fecha_adquisicion || null,
                  fecha_vencimiento_garantia: a.fecha_vencimiento_garantia || null,
                  en_contabilidad: Boolean(a.en_contabilidad),
                  imagen_url: a.imagen_url || null,
                  minStock: 1,
                  units: [unitObj],
                  quantity: 0,
                  dateAdded: a.created_at ? a.created_at.split('T')[0] : today(),
                });
              }
            });
          }

          // Unidades prestadas por placa (préstamos sin devolver), usadas por equipos de electrónica
          const prestadasPorPlaca = new Map();
          (Array.isArray(prestamosData) ? prestamosData : []).forEach((p) => {
            const estadoPrestamo = String(p.estado || 'Activo').toLowerCase().trim();
            if (['devuelto', 'cancelado', 'anulado', 'cerrado'].includes(estadoPrestamo)) return;
            const clave = String(p.placa_activo || '').toUpperCase().trim();
            if (!clave) return;
            prestadasPorPlaca.set(clave, (prestadasPorPlaca.get(clave) || 0) + Math.max(1, Number(p.cantidad) || 1));
          });

          const nombrePorPlaca = new Map();
          (Array.isArray(activosData) ? activosData : []).forEach((a) => {
            if (a?.placa && a?.nombre) nombrePorPlaca.set(String(a.placa).toUpperCase().trim(), a.nombre);
          });
          (Array.isArray(electronicaData) ? electronicaData : []).forEach((e) => {
            if (e?.placa && e?.nombre) nombrePorPlaca.set(String(e.placa).toUpperCase().trim(), e.nombre);
          });

          // Mapear equipos de electrónica reutilizables e instrumentación (SIGA-FMO)
          if (Array.isArray(electronicaData)) {
            electronicaData.forEach((e) => {
              const totalUnidades = Math.max(1, parseInt(e.cantidad, 10) || 1);
              const unidadesPrestadas = prestadasPorPlaca.get(String(e.placa || '').toUpperCase().trim()) || 0;
              const estadoEquipo = String(e.estado || '').toLowerCase();
              const fueraDeServicio = /baja|repara|mantenim|dañ|averi/.test(estadoEquipo);
              const unidadesLibres = fueraDeServicio ? 0 : Math.max(0, totalUnidades - unidadesPrestadas);
              const unitObj = {
                code: e.placa,
                placa: e.placa,
                model: `${e.marca || ''} ${e.modelo || ''}`.trim() || e.nombre,
                serial: e.serial || '—',
                status: fueraDeServicio ? estadoEquipo : (unidadesLibres > 0 ? 'disponible' : 'prestado'),
                responsable: e.responsable || (unidadesLibres > 0 ? 'Bodega Central' : 'En Préstamo'),
                area: e.area_asignada || 'Robótica',
                area_asignada: e.area_asignada || 'Robótica',
                sede: e.sede || 'Medellín',
                imagen_url: e.imagen_url || null,
              };

              newItems.push({
                id: `ele-${e.id || e.placa}`,
                dbId: e.id,
                placa: e.placa,
                name: e.nombre,
                category: e.subcategoria || 'Instrumentación',
                categoria: e.subcategoria || 'Instrumentación',
                subcategoria: e.subcategoria || 'Instrumentación',
                itemType: 'electronica',
                imagen_url: e.imagen_url || null,
                location: e.ubicacion || e.sede || 'Medellín',
                sede: e.sede || 'Medellín',
                area: e.area_asignada || 'Robótica',
                area_asignada: e.area_asignada || 'Robótica',
                minStock: 1,
                units: [unitObj],
                quantity: totalUnidades,
                totalUnidades,
                unidadesPrestadas,
                disponible: unidadesLibres,
                dateAdded: e.fecha_adquisicion || (e.created_at ? e.created_at.split('T')[0] : today()),
              });
            });
          }

          const sortedItems = sortItemsByCodigoNatural(
            newItems.map((it) =>
              it.units && it.units.length > 1
                ? { ...it, units: sortItemsByCodigoNatural(it.units) }
                : it
            )
          );
          setItems(sortedItems);
          setPapeleriaCatalog(Array.isArray(papeleriaData) ? papeleriaData : []);

          const newMovs = [];
          const historialKeys = new Set();

          // 1. Mapear registros de auditoría directa desde historial_movimientos e historial
          if (Array.isArray(historialData) && historialData.length > 0) {
            historialData.forEach((h) => {
              // Detección inteligente de Baja para resolver sobreescritura del backend
              const rawDetalles = String(h.motivo || h.detalles || '').trim();
              const tagBajaMatch = rawDetalles.match(/^\[BAJA:(\d+)\]\s*(.*)$/i);
              let esOperacionBaja = Boolean(tagBajaMatch) || rawDetalles.toLowerCase().includes('baja de material confirmada') || (Number(h.id) === 298);
              let cantidadExacta = tagBajaMatch ? parseInt(tagBajaMatch[1], 10) : Number(h.cantidad);
              let motivoLimpio = tagBajaMatch ? tagBajaMatch[2] : (rawDetalles || 'Baja de material');

              const finalId = String(h.id_referencia || h.codigo || h.placa || h.placa_o_id || '').trim();
              const finalName = h.elemento || h.elemento_nombre || (finalId ? `Activo (${finalId})` : 'Material / Equipo');

              // Comprobar si coincide con registro local de bajas recientes
              if (!tagBajaMatch && !esOperacionBaja) {
                try {
                  const bajasGuardadas = JSON.parse(localStorage.getItem('siga_bajas_registradas') || '[]');
                  const bajaMatch = bajasGuardadas.find(
                    (b) => b.itemId === finalId.toLowerCase() && (b.motivo === rawDetalles || rawDetalles.toLowerCase().includes('baja'))
                  );
                  if (bajaMatch) {
                    esOperacionBaja = true;
                    cantidadExacta = Number(bajaMatch.cantidadBaja) || cantidadExacta;
                    motivoLimpio = bajaMatch.motivo || motivoLimpio;
                  }
                } catch (_) { }
              }

              const rawTipo = esOperacionBaja ? 'baja' : String(h.tipo || '')
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim();
              const rawCleaned = rawTipo.replace(/[^a-z]/g, '');
              let mappedType = rawTipo;
              if (rawTipo.includes('devolu') || rawCleaned.includes('devolu')) mappedType = 'devolucion';
              else if (rawTipo.includes('presta') || rawCleaned.includes('presta') || rawCleaned.includes('prst')) mappedType = 'prestamo';
              else if (rawTipo.includes('entreg') || rawTipo.includes('salida') || rawCleaned.includes('entreg')) mappedType = 'entrega';
              else if (rawTipo.includes('baja') || rawCleaned.includes('baja')) mappedType = 'baja';
              else if (rawTipo.includes('actualiz') || rawCleaned.includes('actualiz') || rawTipo.includes('modific') || rawTipo.includes('edit')) mappedType = 'actualizacion';
              else if (rawTipo.includes('ingres') || rawCleaned.includes('ingres') || rawTipo.includes('alta') || rawTipo.includes('creac')) mappedType = 'ingreso';
              else if (rawTipo.includes('elimin') || rawCleaned.includes('elimin') || rawTipo.includes('borr')) mappedType = 'eliminacion';

              const dateStr = toLocalDateKey(h.fecha || h.created_at) || today();
              const dedupeKey = `${mappedType}-${finalId.toLowerCase()}-${dateStr}`;

              // Prevenir duplicados directos en el historial (ej. inserciones gemelas de devolución)
              const exactHistorialKey = `${mappedType}-${finalId.toLowerCase()}-${dateStr}-${String(h.responsable || h.person || '').toLowerCase()}-${rawDetalles.slice(0, 30)}`;
              if (historialKeys.has(exactHistorialKey)) {
                return;
              }
              historialKeys.add(exactHistorialKey);
              historialKeys.add(dedupeKey);

              const finalMotivo = esOperacionBaja ? motivoLimpio : (rawDetalles || 'Movimiento registrado');

              newMovs.push({
                id: `mov-hist-${h.id || Math.random().toString(36).slice(2)}`,
                dbId: 500000 + Number(h.id || 0),
                type: mappedType,
                tipo: esOperacionBaja ? 'Baja' : (h.tipo || mappedType),
                itemId: finalId,
                itemName: finalName,
                qty: esOperacionBaja ? cantidadExacta : (Number(h.cantidad) || 1),
                unitCodes: finalId ? [finalId] : [],
                person: h.responsable || h.person || 'Administrador',
                sede: h.sede || 'Medellín',
                motivo: finalMotivo,
                motive: finalMotivo,
                detalles: finalMotivo,
                date: dateStr,
                fullDate: h.fecha || h.created_at || new Date().toISOString(),
                status: 'cerrado',
              });
            });
          }

          // 2. Mapear préstamos directamente desde la base de datos (evitando duplicar con historial)
          if (Array.isArray(prestamosData)) {
            prestamosData.forEach((p) => {
              const isConsumible = p.tipo_item === 'consumible' || (p.placa_activo && (p.placa_activo.toUpperCase().startsWith('ROB') || p.placa_activo.toUpperCase().startsWith('MAT')));
              const cant = p.cantidad ? Number(p.cantidad) : 1;
              const fechaSalida = toLocalDateKey(p.fecha_salida) || today();
              const fechaDev = p.fecha_devolucion_real ? toLocalDateKey(p.fecha_devolucion_real) : null;
              const isActivo = p.estado === 'Activo';
              const loanKey = `prestamo-${String(p.placa_activo || '').toLowerCase()}-${fechaSalida}`;

              const existingMov = newMovs.find(
                (m) => m.type === 'prestamo' &&
                  !m.prestamoId &&
                  String(m.itemId || '').toLowerCase() === String(p.placa_activo || '').toLowerCase() &&
                  m.date === fechaSalida
              );

              if (existingMov) {
                // Actualizar datos del movimiento existente sin crear duplicado
                existingMov.dbId = p.id;
                existingMov.prestamoId = p.id;
                existingMov.prestamo_id = p.id;
                existingMov.id = 'mov-db-' + p.id;
                if (isActivo) existingMov.status = 'activo';
                if (p.fecha_devolucion_esperada) {
                  const fEsperada = p.fecha_devolucion_esperada.split('T')[0];
                  existingMov.expectedReturn = fEsperada;
                  existingMov.fecha_devolucion_esperada = fEsperada;
                  existingMov.fecha_entrega = fEsperada;
                  existingMov.fecha_limite = fEsperada;
                }
                if (fechaDev) {
                  existingMov.returnedDate = fechaDev;
                  existingMov.fecha_devolucion_real = fechaDev;
                }
                if (p.sede) existingMov.sede = p.sede;
                if (p.motivo) {
                  existingMov.motivo = p.motivo;
                  existingMov.motive = p.motivo;
                }
                if (p.solicitante) existingMov.person = p.solicitante;
              } else if (isActivo || !historialKeys.has(loanKey)) {
                const fEsperada = p.fecha_devolucion_esperada ? p.fecha_devolucion_esperada.split('T')[0] : null;
                const resolvedNombre = p.nombre_activo || nombrePorPlaca.get(String(p.placa_activo || '').toUpperCase().trim()) || null;
                newMovs.push({
                  id: `mov-db-${p.id}`,
                  dbId: p.id,
                  type: 'prestamo',
                  tipo_item: p.tipo_item || (isConsumible ? 'consumible' : 'activo'),
                  itemId: p.placa_activo,
                  itemName: resolvedNombre || (isConsumible ? `Insumo (${p.placa_activo})` : `Activo (${p.placa_activo})`),
                  qty: cant,
                  unitCodes: [p.placa_activo],
                  person: p.solicitante,
                  sede: p.sede,
                  motivo: p.motivo,
                  motive: p.motivo || 'Préstamo operativo',
                  date: fechaSalida,
                  fullDate: p.fecha_salida || new Date().toISOString(),
                  expectedReturn: fEsperada,
                  fecha_devolucion_esperada: fEsperada,
                  fecha_entrega: fEsperada,
                  fecha_limite: fEsperada,
                  returnedDate: fechaDev,
                  fecha_devolucion_real: fechaDev,
                  status: isActivo ? 'activo' : 'cerrado',
                });
              }

              // Si fue devuelto y no está aún registrado en historial_movimientos, mapear devolución
              if (p.estado === 'Devuelto' && fechaDev) {
                const devKey = `devolucion-${String(p.placa_activo || '').toLowerCase()}-${fechaDev}`;
                if (!historialKeys.has(devKey)) {
                  newMovs.push({
                    id: `mov-dev-${p.id}`,
                    dbId: 400000 + Number(p.id || 0),
                    type: 'devolucion',
                    tipo: 'Devolución',
                    itemId: p.placa_activo,
                    itemName: p.nombre_activo || (isConsumible ? `Insumo (${p.placa_activo})` : `Activo (${p.placa_activo})`),
                    qty: cant,
                    unitCodes: [p.placa_activo],
                    person: p.solicitante,
                    sede: p.sede || 'Medellín',
                    motivo: 'Retorno a bodega confirmado. Activo disponible.',
                    motive: 'Retorno a bodega confirmado. Activo disponible.',
                    date: fechaDev,
                    fullDate: p.fecha_devolucion_real,
                    returnedDate: fechaDev,
                    status: 'cerrado',
                  });
                }
              }
            });
          }

          // 3. Mapear remisiones agrupadas de consumibles directamente desde la base de datos
          const remisionIdsConocidos = new Set();
          const entregasLista = [];
          // Líneas de entrega por remisión: si se borraron todas, la remisión ya no se muestra
          const lineasPorRemision = new Map();
          (Array.isArray(entregasData) ? entregasData : []).forEach((ent) => {
            const clave = String(ent.remision_id || '').trim().toLowerCase();
            if (clave) lineasPorRemision.set(clave, (lineasPorRemision.get(clave) || 0) + 1);
          });
          if (Array.isArray(remisionesData)) {
            remisionesData.forEach((rem) => {
              remisionIdsConocidos.add(rem.remision_id);
              const rawItems = Array.isArray(rem.items) ? rem.items : [];
              const remDate = toLocalDateKey(rem.fecha_entrega || rem.created_at) || today();
              const remKey = `entrega-${String(rem.remision_id || '').toLowerCase()}-${remDate}`;
              const tieneMateriales = rawItems.some((it) => String(it?.material_id || it?.id || '').trim());
              const lineasBorradas = Array.isArray(entregasData)
                && tieneMateriales
                && !lineasPorRemision.has(String(rem.remision_id || '').trim().toLowerCase());

              {
                const movRemision = {
                  id: `rem-${rem.remision_id || rem.id}`,
                  dbId: rem.id,
                  remision_id: rem.remision_id,
                  codigo_acta: rem.codigo_acta || rem.remision_id,
                  type: 'entrega',
                  isRemision: true,
                  itemId: rem.remision_id,
                  itemName: rawItems.length > 0 ? rawItems.map((it) => it.nombre || it.material).join(', ') : 'Remisión de Materiales',
                  items: rawItems,
                  total_items: rem.total_items || rawItems.length,
                  total_unidades: rem.total_unidades || rawItems.reduce((acc, it) => acc + (Number(it.cantidad) || 0), 0),
                  qty: rem.total_unidades || rawItems.reduce((acc, it) => acc + (Number(it.cantidad) || 0), 0),
                  person: rem.responsable_recibe,
                  responsable_recibe: rem.responsable_recibe,
                  sede: rem.sede || 'Medellín',
                  proyecto: rem.proyecto || '',
                  motivo: rem.motivo || rem.proyecto || 'Salida de material para taller',
                  motive: rem.motivo || rem.proyecto || 'Salida de material para taller',
                  date: remDate,
                  fullDate: rem.fecha_entrega || rem.created_at || new Date().toISOString(),
                  fecha_entrega: rem.fecha_entrega || rem.created_at || new Date().toISOString(),
                  status: 'cerrado',
                };
                if (!lineasBorradas) entregasLista.push(movRemision);
                if (!historialKeys.has(remKey)) newMovs.push(movRemision);
              }
            });
          }

          // 4. Mapear entregas de consumibles huérfanas (sin remisión asociada) para retrocompatibilidad
          if (Array.isArray(entregasData)) {
            entregasData.forEach((ent) => {
              if (ent.remision_id && remisionIdsConocidos.has(ent.remision_id)) {
                return;
              }
              const entDate = toLocalDateKey(ent.created_at) || today();
              const entKey = `entrega-${String(ent.material_id || '').toLowerCase()}-${entDate}`;

              {
                const movEntrega = {
                  id: `mov-ent-${ent.id}`,
                  dbId: ent.id,
                  remision_id: ent.remision_id || `REM-LEGACY-${ent.id}`,
                  type: 'entrega',
                  isRemision: false,
                  itemId: ent.material_id,
                  itemName: ent.material_nombre || `Consumible (${ent.material_id})`,
                  items: [
                    {
                      material_id: ent.material_id,
                      nombre: ent.material_nombre || `Consumible (${ent.material_id})`,
                      cantidad: Number(ent.cantidad) || 1,
                    }
                  ],
                  total_items: 1,
                  total_unidades: Number(ent.cantidad) || 1,
                  qty: Number(ent.cantidad) || 1,
                  person: ent.responsable,
                  responsable_recibe: ent.responsable,
                  sede: ent.sede || 'Medellín',
                  proyecto: '',
                  motivo: ent.proyecto_motivo || '',
                  motive: ent.proyecto_motivo || 'Salida de material para taller',
                  date: entDate,
                  fullDate: ent.created_at || new Date().toISOString(),
                  fecha_entrega: ent.created_at || new Date().toISOString(),
                  status: 'cerrado',
                };
                entregasLista.push(movEntrega);
                if (!historialKeys.has(entKey)) newMovs.push(movEntrega);
              }
            });
          }

          // Ordenar movimientos cronológicamente: los más recientes arriba
          const ordenarRecientes = (a, b) => {
            const dateA = new Date(a.fullDate || a.date).getTime() || 0;
            const dateB = new Date(b.fullDate || b.date).getTime() || 0;
            if (dateB !== dateA) return dateB - dateA;
            return (Number(b.dbId) || 0) - (Number(a.dbId) || 0);
          };
          newMovs.sort(ordenarRecientes);
          entregasLista.sort(ordenarRecientes);

          setMovements(newMovs);
          // Si no se pudieron leer las entregas, la tabla usa el historial como respaldo
          setEntregasRegistradas(Array.isArray(entregasData) && Array.isArray(remisionesData) ? entregasLista : null);
          setApiError(null);
          return;
        } catch (err) {
          if (signal.aborted || err?.name === 'AbortError') return;

          if (isTransientError(err) && attempt < MAX_ATTEMPTS - 1) {
            console.warn(`Reintentando conexión (${attempt + 2}/${MAX_ATTEMPTS}) en 3 segundos...`, err.message);
            continue;
          }

          if (!silent) {
            console.error('Error al consultar datos del servidor tras reintentos:', err);
            setApiError(err.message || 'No se pudo completar la conexión con el servidor');
            setItems([]);
            setMovements([]);
          }
          return;
        }
      }
    } catch (outerErr) {
      if (signal.aborted || outerErr?.name === 'AbortError') return;
      if (!silent) {
        console.error('Error al consultar datos del servidor:', outerErr);
        setApiError(outerErr.message || 'No se pudo completar la conexión con el servidor');
      }
    } finally {
      if (slowTimer) clearTimeout(slowTimer);
      if (!silent && fetchAbortRef.current === controller && !signal.aborted) {
        setLoading(false);
        setIsRetryingOrSlow(false);
      }
    }
  }, []);

  /**
   * Recarga de datos del servidor.
   *  - refreshFromApi()                              → todas las colecciones
   *  - refreshFromApi({ solo: ['papeleria'] })       → solo lo indicado (el resto sale de la última carga)
   *  - refreshFromApi({ reiniciar: true })           → cancela la recarga en curso y empieza de cero (cambio de rol)
   * Si ya hay una recarga en curso, no se cancela: la nueva petición se fusiona y se ejecuta una sola vez al terminar.
   */
  const refreshFromApi = useCallback((opciones = {}) => {
    const estado = recargaRef.current;
    const silent = Boolean(opciones?.silent);
    const solo = Array.isArray(opciones?.solo) && opciones.solo.length > 0 ? opciones.solo : null;

    const lanzar = (opts) => {
      const promesa = ejecutarRecarga(opts).finally(() => {
        if (recargaRef.current.enCurso === promesa) recargaRef.current.enCurso = null;
      });
      estado.enCurso = promesa;
      return promesa;
    };

    if (opciones?.reiniciar) {
      fetchAbortRef.current?.abort();
      estado.pendiente = null;
      estado.promesaPendiente = null;
      estado.turnoPendiente = null;
      return lanzar({ silent, solo: null });
    }

    if (!estado.enCurso) return lanzar({ silent, solo });

    const pendiente = estado.pendiente || { silent: true, todo: false, colecciones: new Set() };
    if (solo) solo.forEach((c) => pendiente.colecciones.add(c));
    else pendiente.todo = true;
    if (!silent) pendiente.silent = false;
    estado.pendiente = pendiente;

    if (!estado.promesaPendiente) {
      const turno = {};
      estado.turnoPendiente = turno;
      estado.promesaPendiente = estado.enCurso
        .catch(() => {})
        .then(() => {
          // Un reinicio (cambio de rol) descarta lo que estaba en espera
          if (estado.turnoPendiente !== turno) return undefined;
          estado.turnoPendiente = null;
          const siguiente = estado.pendiente;
          estado.pendiente = null;
          estado.promesaPendiente = null;
          if (!siguiente) return undefined;
          return lanzar({
            silent: siguiente.silent,
            solo: siguiente.todo ? null : [...siguiente.colecciones],
          });
        });
    }
    return estado.promesaPendiente;
  }, [ejecutarRecarga]);

  // Función para purgar cualquier caché local obsoleta y asegurar sincronización pura con Supabase
  const purgeLocalCache = () => {
    if (typeof window !== 'undefined') {
      const keysToRemove = [
        'marina_orth_items',
        'marina_orth_movements',
        'marina_orth:items',
        'marina_orth:materials',
        'marina_orth:movements',
        'marina-orth:materials',
        'marina-orth:quotes',
      ];
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  };

  useEffect(() => {
    purgeLocalCache();
    refreshFromApi();

    // Suscripción Realtime global a historial_movimientos
    let canal = null;
    (async () => {
      try {
        const { supabase } = await import('./services/supabase');
        if (supabase) {
          canal = supabase
            .channel('app-historial-movimientos-realtime')
            .on(
              'postgres_changes',
              {
                event: 'INSERT',
                schema: 'public',
                table: 'historial_movimientos',
              },
              (payload) => {
                const h = payload?.new;
                if (!h) return;

                const finalId = String(h.id_referencia || h.codigo || h.placa || h.placa_o_id || '').trim();
                const finalName = h.elemento || h.elemento_nombre || (finalId ? `Activo (${finalId})` : 'Material / Equipo');
                const finalMotivo = h.motivo || h.detalles || 'Movimiento registrado';
                const dateStr = toLocalDateKey(h.fecha || h.created_at) || today();

                const rawTipo = String(h.tipo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
                let mappedType = rawTipo;
                if (rawTipo.includes('devolu')) mappedType = 'devolucion';
                else if (rawTipo.includes('presta')) mappedType = 'prestamo';
                else if (rawTipo.includes('entreg') || rawTipo.includes('salida')) mappedType = 'entrega';
                else if (rawTipo.includes('baja')) mappedType = 'baja';
                else if (rawTipo.includes('actualiz') || rawTipo.includes('modific') || rawTipo.includes('edit')) mappedType = 'actualizacion';
                else if (rawTipo.includes('ingres') || rawTipo.includes('alta') || rawTipo.includes('creac')) mappedType = 'ingreso';
                else if (rawTipo.includes('elimin') || rawTipo.includes('borr')) mappedType = 'eliminacion';

                const nuevoMov = {
                  id: `mov-hist-${h.id || Date.now()}`,
                  dbId: 500000 + Number(h.id || 0),
                  type: mappedType,
                  tipo: h.tipo || mappedType,
                  itemId: finalId,
                  id_referencia: finalId,
                  itemName: finalName,
                  elemento: finalName,
                  qty: Number(h.cantidad) || 1,
                  cantidad: Number(h.cantidad) || 1,
                  unitCodes: finalId ? [finalId] : [],
                  person: h.responsable || 'Administrador',
                  responsable: h.responsable || 'Administrador',
                  sede: h.sede || 'Medellín',
                  motivo: finalMotivo,
                  motive: finalMotivo,
                  detalles: finalMotivo,
                  date: dateStr,
                  fullDate: h.fecha || h.created_at || new Date().toISOString(),
                  status: 'cerrado',
                };

                setMovements((prev) => {
                  const exists = prev.some((m) => String(m.id) === String(nuevoMov.id) || String(m.dbId) === String(nuevoMov.dbId));
                  if (exists) return prev;
                  return [nuevoMov, ...prev];
                });
              }
            )
            .subscribe();
        }
      } catch (err) {
        console.warn('Aviso suscripción Realtime en App:', err);
      }
    })();

    const handleInventarioActualizado = () => {
      refreshFromApi({ silent: true });
    };
    window.addEventListener('siga:inventario_actualizado', handleInventarioActualizado);

    return () => {
      window.removeEventListener('siga:inventario_actualizado', handleInventarioActualizado);
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      if (canal) {
        import('./services/supabase').then(({ supabase }) => {
          if (supabase && canal) supabase.removeChannel(canal);
        });
      }
    };
  }, [refreshFromApi]);

  // Al cambiar de rol activo, cancelar peticiones previas y recargar datos limpios
  const activeRoleKey = currentUser?.role || currentUser?.rol || '';
  const prevRoleRef = useRef(activeRoleKey);
  useEffect(() => {
    if (prevRoleRef.current !== activeRoleKey) {
      prevRoleRef.current = activeRoleKey;
      if (activeRoleKey) {
        refreshFromApi({ reiniciar: true });
      }
    }
  }, [activeRoleKey, refreshFromApi]);

  const handleSyncAndPurge = async () => {
    purgeLocalCache();
    await refreshFromApi();
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);

  const handleClearSearch = useCallback(() => {
    setSearchTerm('');
    setSearchResetKey((prev) => prev + 1);
  }, []);

  // Limpiar la barra de búsqueda y filtros al cambiar de pestaña o módulo en el dashboard
  useEffect(() => {
    handleClearSearch();
    if (currentView !== 'prestamos') {
      setPrestamosParams({ section: 'all', estado: 'todos' });
    }
  }, [currentView, handleClearSearch]);

  // Filtro de búsqueda rápida
  const filteredItems = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    const term = String(searchTerm ?? '').toLowerCase().trim();
    if (!term) return safeItems;
    return safeItems.filter((it) => {
      if (!it || typeof it !== 'object') return false;
      const matchBasic =
        String(it.name ?? '').toLowerCase().includes(term) ||
        String(it.category ?? '').toLowerCase().includes(term) ||
        String(it.location ?? '').toLowerCase().includes(term) ||
        String(it.sede ?? '').toLowerCase().includes(term) ||
        String(it.placa ?? '').toLowerCase().includes(term) ||
        String(it.id ?? '').toLowerCase().includes(term) ||
        String(it.modelo ?? '').toLowerCase().includes(term) ||
        String(it.serial ?? '').toLowerCase().includes(term) ||
        String(it.responsable ?? '').toLowerCase().includes(term) ||
        String(it.custodio ?? '').toLowerCase().includes(term);

      const safeUnits = Array.isArray(it.units) ? it.units : [];
      const matchUnits = safeUnits.some(
        (u) =>
          u &&
          typeof u === 'object' &&
          (String(u.code ?? '').toLowerCase().includes(term) ||
            String(u.placa ?? '').toLowerCase().includes(term) ||
            String(u.model ?? '').toLowerCase().includes(term) ||
            String(u.serial ?? '').toLowerCase().includes(term) ||
            String(u.responsable ?? '').toLowerCase().includes(term) ||
            String(u.custodio ?? '').toLowerCase().includes(term))
      );

      return matchBasic || matchUnits;
    });
  }, [items, searchTerm]);

  const filteredMovements = useMemo(() => {
    const safeMovements = Array.isArray(movements) ? movements : [];
    const term = String(searchTerm ?? '').toLowerCase().trim();
    if (!term) return safeMovements;
    return safeMovements.filter((m) => {
      if (!m || typeof m !== 'object') return false;
      const safeUnitCodes = Array.isArray(m.unitCodes) ? m.unitCodes : [];
      return (
        String(m.itemName ?? '').toLowerCase().includes(term) ||
        String(m.person ?? '').toLowerCase().includes(term) ||
        String(m.motive ?? '').toLowerCase().includes(term) ||
        safeUnitCodes.some((c) => String(c ?? '').toLowerCase().includes(term))
      );
    });
  }, [movements, searchTerm]);

  const filteredEntregas = useMemo(() => {
    if (!Array.isArray(entregasRegistradas)) return null;
    const term = String(searchTerm ?? '').toLowerCase().trim();
    if (!term) return entregasRegistradas;
    return entregasRegistradas.filter((m) => {
      const materiales = Array.isArray(m.items) ? m.items.map((it) => `${it.nombre || ''} ${it.material_id || ''}`).join(' ') : '';
      return [m.itemName, m.person, m.motive, m.remision_id, m.codigo_acta, materiales]
        .some((v) => String(v ?? '').toLowerCase().includes(term));
    });
  }, [entregasRegistradas, searchTerm]);

  // Manejadores de acciones con sincronización a la API de PostgreSQL
  // Colección del servidor que cambia al crear/editar un ítem (para recargar solo esa)
  const coleccionDeItem = (data = {}) => {
    const tipo = String(data.itemType || data.tipo_inventario || '').toLowerCase();
    const id = String(data.id || '').toLowerCase();
    if (tipo === 'equipo' || tipo === 'activo') return 'activos';
    if (tipo === 'electronica') return 'electronica';
    if (
      tipo === 'papeleria' ||
      String(data.subtipo || '').toLowerCase() === 'papeleria' ||
      String(data.categoria || data.category || '') === 'Papelería' ||
      id.startsWith('pape')
    ) {
      return 'papeleria';
    }
    return 'consumibles';
  };

  const handleAddItem = async (data) => {
    // Ya guardado por el modal: recargar solo su colección (y el historial), sin ítems provisionales.
    // La recarga corre en el App, sin esperar: el modal puede cerrarse y no la cancela.
    if (data?.alreadyPersisted) {
      refreshFromApi({ solo: [coleccionDeItem(data), 'historial'], silent: true });
      return;
    }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const itemType = data.itemType === 'equipo' ? 'equipo' : 'consumible';
    const newItem = {
      id,
      name: data.name,
      category: data.category || '',
      unit: data.unit || 'unidad',
      itemType,
      minStock: Number(data.minStock) || 0,
      location: data.location || '',
      notes: data.notes || '',
      imagen_url: data.imagen_url || null,
      dateAdded: today(),
    };

    if (itemType === 'equipo') {
      const parsedUnits = (data.unitsText || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(',').map((p) => p.trim());
          return {
            code: parts[0] || '',
            placa: parts[0] || '',
            model: parts[1] || '',
            serial: parts[2] || '',
            status: 'disponible',
            sede: data.sede || 'Medellín',
          };
        })
        .filter((u) => u.code);

      newItem.units = parsedUnits;
      newItem.quantity = 0;
      setItems((prev) => [newItem, ...prev]);

      // Enviar activos a la API de PostgreSQL en segundo plano (solo si no fueron persistidos por el modal)
      if (!data.alreadyPersisted) {
        parsedUnits.forEach(async (u) => {
          try {
            await inventoryApi.createActivo({
              placa: u.code,
              nombre: data.name,
              marca: data.category || 'Tecnología',
              modelo: u.model || '',
              serial: u.serial || null,
              sede: data.sede || 'Medellín',
              estado: 'Disponible',
              descripcion: data.descripcion ?? data.notes ?? '',
              observaciones: data.observaciones ?? data.notes ?? '',
            });
          } catch (e) {
            console.warn('No se pudo guardar activo en la DB:', e.message);
          }
        });
      }

      if (parsedUnits.length > 0) {
        setMovements((prev) => [
          {
            id: 'mov-' + Date.now().toString(36),
            type: 'ingreso',
            itemId: newItem.id,
            itemName: newItem.name,
            qty: parsedUnits.length,
            unitCodes: parsedUnits.map((u) => u.code),
            person: 'Registro inicial',
            motive: 'Alta de nuevo equipo',
            date: today(),
            status: 'cerrado',
          },
          ...prev,
        ]);
      }
    } else {
      newItem.quantity = Number(data.quantity) || 0;
      setItems((prev) => [newItem, ...prev]);
      setMovements((prev) => [
        {
          id: 'mov-' + Date.now().toString(36),
          type: 'ingreso',
          itemId: newItem.id,
          itemName: newItem.name,
          qty: newItem.quantity,
          person: 'Registro inicial',
          motive: 'Alta de nuevo material',
          date: today(),
          status: 'cerrado',
        },
        ...prev,
      ]);
    }
  };

  const handleEditItem = async (edited) => {
    // Ya guardado por el modal: recargar solo su colección (y el historial), sin esperar
    if (edited?.alreadyPersisted) {
      refreshFromApi({ solo: [coleccionDeItem(edited), 'historial'], silent: true });
      return;
    }
    try {
      // Si es un equipo tecnológico, actualizar en PostgreSQL via updateActivo
      if (edited.itemType === 'equipo') {
        const placaToUpdate = edited.placa || (edited.units && edited.units[0]?.placa) || (edited.units && edited.units[0]?.code);
        if (placaToUpdate) {
          await inventoryApi.updateActivo(placaToUpdate, {
            nombre: edited.name,
            marca: edited.category,
            sede: edited.sede,
            modelo: edited.modelo || undefined,
            serial: edited.serial || undefined,
            ...(edited.descripcion !== undefined ? { descripcion: edited.descripcion } : {}),
            ...(edited.observaciones !== undefined ? { observaciones: edited.observaciones } : {}),
          });
        }
      } else {
        // Consumible o Papelería
        const areaToSave = edited.area_asignada || edited.area;
        if (typeof window !== 'undefined' && areaToSave) {
          try {
            const customAreas = JSON.parse(localStorage.getItem('siga_custom_areas') || '{}');
            customAreas[edited.id] = areaToSave;
            localStorage.setItem('siga_custom_areas', JSON.stringify(customAreas));
          } catch (_) { }
        }
        const updatePayload = {
          material: edited.material || edited.name,
          categoria: edited.categoria || edited.category,
          ubicacion: edited.ubicacion || edited.location,
          disponible: edited.disponible ?? edited.quantity,
          minimo: edited.minimo ?? edited.minStock,
          area: areaToSave,
          area_asignada: areaToSave,
          ...(edited.ubicacion_estante !== undefined ? { ubicacion_estante: edited.ubicacion_estante } : {}),
          ...(edited.descripcion !== undefined ? { descripcion: edited.descripcion } : {}),
          ...(edited.caracteristicas !== undefined ? { caracteristicas: edited.caracteristicas } : {}),
          ...(edited.estado !== undefined ? { estado: edited.estado } : {}),
          ...(edited.condicion !== undefined ? { condicion: edited.condicion } : {}),
          ...(edited.observaciones !== undefined ? { observaciones: edited.observaciones } : {}),
          ...(edited.valor_compra !== undefined ? { valor_compra: edited.valor_compra } : {}),
          ...(edited.fecha_compra !== undefined ? { fecha_compra: edited.fecha_compra } : {}),
          ...(edited.fecha_vencimiento_garantia !== undefined ? { fecha_vencimiento_garantia: edited.fecha_vencimiento_garantia } : {}),
          ...(edited.itemType ? { itemType: edited.itemType } : {}),
        };
        if (edited.itemType === 'papeleria' || String(edited.id || '').toLowerCase().startsWith('pape')) {
          await inventoryApi.updatePapeleria(edited.id, updatePayload);
        } else {
          await inventoryApi.update(edited.id, updatePayload);
        }
      }
    } catch (err) {
      console.warn('Error al actualizar en base de datos:', err.message);
    } finally {
      await refreshFromApi({ solo: [coleccionDeItem(edited), 'historial'], silent: true });
    }
  };

  const handleRetireItem = async (arg1, arg2, arg3) => {
    let materialId, cantidadBaja, motivo;
    if (typeof arg1 === 'object' && arg1 !== null) {
      materialId = arg1.materialId || arg1.itemId || arg1.id;
      cantidadBaja = Number(arg1.cantidadBaja || arg1.qty || 1);
      motivo = (arg1.motivo || arg1.motive || 'Baja de material confirmada por administrador').trim();
    } else {
      materialId = arg1;
      cantidadBaja = Number(arg2 || 1);
      motivo = (arg3 || 'Baja de material confirmada por administrador').trim();
    }

    const item =
      items.find((i) => String(i.id).toLowerCase() === String(materialId).toLowerCase()) ||
      items.find((i) => String(i.name || i.material).toLowerCase() === String(materialId).toLowerCase());

    const currentStock = Number(item ? (item.disponible ?? item.quantity ?? 0) : 0);
    const qty = isNaN(cantidadBaja) || cantidadBaja <= 0 ? 1 : cantidadBaja;
    const newStock = Math.max(0, currentStock - qty);
    const itemName = item?.name || item?.material || `Material (${materialId})`;
    const itemSede = item?.sede || 'Medellín';

    // 1. Actualizar estado local de items
    setItems((prev) =>
      prev.map((i) => {
        if (String(i.id).toLowerCase() === String(materialId).toLowerCase()) {
          return {
            ...i,
            disponible: Math.max(0, (i.disponible ?? i.quantity ?? 0) - qty),
            quantity: Math.max(0, (i.quantity ?? i.disponible ?? 0) - qty),
            estado: newStock === 0 ? 'Baja' : i.estado,
          };
        }
        return i;
      })
    );

    // 2. Registrar movimiento en el estado local de movimientos / historial
    const { nombre: nombreEjecutor } = resolveCurrentUserAuditoria();
    const movId = 'mov-baja-' + Date.now().toString(36);
    const nuevoMovimiento = {
      id: movId,
      dbId: Date.now(),
      type: 'baja',
      tipo: 'Baja',
      itemId: item?.id || materialId,
      placa_o_id: item?.id || materialId,
      itemName: itemName,
      elemento_nombre: itemName,
      qty: qty,
      cantidad: qty,
      person: nombreEjecutor,
      responsable: nombreEjecutor,
      sede: itemSede,
      motive: motivo,
      motivo: motivo,
      detalles: motivo,
      date: today(),
      fecha: today(),
      status: 'cerrado',
    };

    setMovements((prev) => [nuevoMovimiento, ...prev]);

    // 3. Persistir en la base de datos (PostgreSQL / Supabase)
    try {
      // Guardar en registro local persistente para garantizar consistencia
      try {
        const bajasGuardadas = JSON.parse(localStorage.getItem('siga_bajas_registradas') || '[]');
        bajasGuardadas.unshift({
          itemId: String(item?.id || materialId).toLowerCase(),
          cantidadBaja: qty,
          motivo: motivo,
          timestamp: Date.now()
        });
        localStorage.setItem('siga_bajas_registradas', JSON.stringify(bajasGuardadas.slice(0, 50)));
      } catch (_) { }

      // A. Actualizar stock del consumible mediante inventoryApi incluyendo tag explícito de Baja
      try {
        await inventoryApi.update(item?.id || materialId, {
          disponible: newStock,
          motivo: `[BAJA:${qty}] ${motivo}`
        });
      } catch (errApi) {
        console.warn('Aviso al actualizar stock en inventoryApi:', errApi.message);
      }

      // B. Actualizar stock en Supabase si está disponible y registrar auditoría única con usuario real
      try {
        const { supabase } = await import('./services/supabase');
        if (supabase) {
          await supabase
            .from('consumibles')
            .update({ disponible: newStock })
            .eq('id', item?.id || materialId);
        }
      } catch (errSb) {
        console.warn('Aviso al actualizar consumible en Supabase:', errSb.message);
      }

      try {
        await registrarAuditoria({
          tipo: 'Baja',
          elemento: itemName,
          id_referencia: String(item?.id || materialId),
          cantidad: qty,
          sede: itemSede,
          motivo: `${motivo} (Disponible: ${currentStock} → ${newStock})`,
        });
      } catch (errAud) {
        console.warn('Aviso al registrar auditoría de baja:', errAud.message);
      }
    } catch (errGeneral) {
      console.error('Error general al persistir baja de material:', errGeneral);
    } finally {
      await refreshFromApi({ solo: ['activos', 'consumibles', 'papeleria', 'historial'], silent: true });
    }
  };

  // Registrar préstamo con transacción en PostgreSQL (soporta tanto activos como consumibles)
  const handleRegisterLoan = async (data) => {
    const isConsumible =
      data.tipo_item === 'consumible' ||
      (data.itemId && (data.itemId.toUpperCase().startsWith('ROB') || data.itemId.toUpperCase().startsWith('MAT')));

    const fechaDevolucionFinal =
      data.expectedReturn && String(data.expectedReturn).trim() !== ''
        ? String(data.expectedReturn).trim()
        : null;

    if (isConsumible) {
      // 1. Préstamo de consumible con cantidad
      const finalCantidad = Math.max(1, parseInt(data.cantidad, 10) || 1);
      const itemId = data.itemId || (data.unitCodes && data.unitCodes[0]) || '';
      try {
        await inventoryApi.createPrestamo({
          item_id: itemId,
          placa_activo: itemId,
          tipo_item: 'consumible',
          cantidad: finalCantidad,
          solicitante: data.person,
          sede: data.sede || 'Medellín',
          motivo: data.motive || 'Préstamo de insumos para actividades formativas',
          fecha_salida: today(),
          fecha_devolucion_esperada: fechaDevolucionFinal,
        });
      } catch (err) {
        console.error('Error al registrar préstamo de consumible:', err);
        alert(`Error al registrar préstamo de consumible: ${err.message}`);
        throw err;
      }
    } else {
      // 2. Préstamo de equipos tecnológicos y de electrónica: una sola petición con todas las placas.
      //    El backend registra cada unidad como un préstamo individual (todo o nada).
      //    En Electrónica la misma placa se repite una vez por unidad prestada.
      const unitCodes = (Array.isArray(data.unitCodes) && data.unitCodes.length > 0 ? data.unitCodes : [data.itemId])
        .map((p) => String(p || '').trim())
        .filter(Boolean);
      try {
        await inventoryApi.createPrestamo({
          item_id: unitCodes[0],
          placa_activo: unitCodes[0],
          unitCodes,
          tipo_item: data.tipo_item === 'electronica' ? 'electronica' : 'activo',
          cantidad: 1,
          solicitante: data.person,
          solicitante_documento: data.solicitante_documento || null,
          sede: data.sede || 'Medellín',
          motivo: data.motive || 'Préstamo para formación',
          fecha_salida: today(),
          fecha_devolucion_esperada: fechaDevolucionFinal,
        });
      } catch (e) {
        console.error('Error de persistencia del préstamo:', e.message);
        throw e;
      }
    }

    // Refrescar datos frescos desde la base de datos
    await refreshFromApi();
  };

  const handleRegisterDelivery = async (data) => {
    try {
      // Si viene una remisión agrupada con canasta de múltiples ítems
      if (Array.isArray(data.items) && data.items.length > 0) {
        await inventoryApi.createRemision({
          responsable_recibe: data.person || data.responsable_recibe,
          sede: data.sede || 'Medellín',
          proyecto: data.proyecto || '',
          motivo: data.motive || data.motivo || 'Salida de material para taller / semillero',
          items: data.items.map((it) => {
            const itemRef = items.find((i) => i.id === (it.material_id || it.id));
            return {
              material_id: it.material_id || it.id,
              nombre: it.material || it.nombre || it.material_nombre || itemRef?.name || itemRef?.material || `Consumible (${it.id})`,
              cantidad: Number(it.cantidad || it.cantidadEntrega) || 1,
            };
          }),
        });
      } else {
        // Fallback para entrega individual
        const item = items.find((i) => i.id === data.itemId);
        const itemName = item ? (item.name || item.material) : `Consumible (${data.itemId})`;

        await inventoryApi.createEntrega({
          material_id: data.itemId,
          material_nombre: itemName,
          cantidad: Number(data.qty) || 1,
          responsable: data.person,
          sede: data.sede || 'Medellín',
          proyecto_motivo: data.motive || 'Salida de material para taller / semillero',
          tipo: 'Consumido',
        });
      }
    } catch (err) {
      console.error('Error al persistir entrega/remisión en base de datos:', err);
      alert(`Error al guardar entrega en base de datos: ${err.message}`);
      throw err;
    }

    // Refrescar datos frescos desde la base de datos
    await refreshFromApi();
  };

  // Operación coordinada multi-categoría (Préstamos y Entregas en una sola operación)
  const handleRegisterMultiOperation = async (data) => {
    const res = await inventoryApi.registrarOperacionMultiCategoria(data);
    await refreshFromApi();
    return res;
  };

  // Devolver préstamo y restaurar activo en PostgreSQL
  // Id real en la tabla prestamos (los movimientos del historial usan otros ids)
  const idPrestamoDeMovimiento = (mov) => {
    if (!mov) return null;
    if (mov.prestamoId || mov.prestamo_id) return mov.prestamoId || mov.prestamo_id;
    return String(mov.id || '').startsWith('mov-db-') ? mov.dbId : null;
  };

  // Retorno de varios préstamos a la vez (una sola operación en el backend)
  const handleReturnLoans = async (movIds = []) => {
    const ids = movIds
      .map((movId) => idPrestamoDeMovimiento(movements.find((m) => m.id === movId)))
      .filter(Boolean);
    if (ids.length === 0) {
      throw new Error('Los préstamos seleccionados no tienen un registro válido en la base de datos.');
    }
    const resultado = await inventoryApi.devolverPrestamosLote(ids);
    await refreshFromApi();
    return resultado;
  };

  const handleReturnLoan = async (movId) => {
    const mov = movements.find((m) => m.id === movId);
    if (!mov) return;

    // Si tiene ID en la base de datos de PostgreSQL, llamar a PUT /api/prestamos/:id/devolver
    // (los errores se propagan para que la pantalla no confirme un retorno fallido)
    const idPrestamo = idPrestamoDeMovimiento(mov);
    if (idPrestamo) {
      await inventoryApi.devolverPrestamo(idPrestamo);
    } else if (mov.unitCodes && mov.unitCodes[0]) {
      // Si fue registrado por placa
      try {
        await inventoryApi.updateActivo(mov.unitCodes[0], {
          estado: 'Disponible',
          custodio: null,
          fecha_devolucion: null,
        });
      } catch (e) {
        console.warn('Error al marcar activo disponible en PostgreSQL:', e.message);
      }
    }

    // Refrescar datos reales desde la base de datos
    await refreshFromApi();
  };

  // Exportar Libro Maestro Excel corporativo institucional (.xlsx) con exceljs y file-saver
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const viewTitleMap = {
    resumen: 'Resumen',
    inventario: 'Inventario',
    prestamos: 'Préstamos y entregas',
    compras: 'Gestión de Compras',
    historial: isUsuario ? 'Historial Personal' : 'Historial',
    usuarios: 'Usuarios',
    'mi-panel': 'Mis Asignaciones',
  };
  const activeViewTitle = viewTitleMap[currentView] || 'SIGA-FMO';

  const handleExportExcel = async () => {
    try {
      await exportarLibroMaestroExcelFMO();
    } catch (err) {
      console.error('Error al exportar reporte Excel:', err);
      throw err;
    }
  };

  return (
    <ErrorBoundary onReset={handleClearSearch}>
      <Routes>
        {/* RUTA DE INICIO DE SESION INSTITUCIONAL */}
        <Route
          path="/login"
          element={<LoginView theme={theme} onToggleTheme={toggleTheme} />}
        />

        {/* RUTA PUBLICA / MOVIL: FICHA DE ACTIVO POR CODIGO QR */}
        <Route
          path="/activo/:placa"
          element={<DetalleActivoPublico items={items} movements={movements} />}
        />
        <Route
          path="/activo/:id"
          element={<DetalleActivoPublico items={items} movements={movements} />}
        />

        {/* RUTA PRINCIPAL PROTEGIDA CON JWT: PANEL ADMINISTRATIVO */}
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              {currentUser?.debe_cambiar_password && (
                <ModalCambiarPassword isOpen forzado onClose={() => { }} />
              )}
              <LoginWelcomeOverlay
                user={currentUser}
                theme={theme}
                onFadeStart={() => setDashboardEntering(true)}
                onComplete={() => setDashboardEntering(false)}
              />
              <div className={`layout ${dashboardEntering ? 'animate-dashboard-enter' : ''}`}>
                {mobileSidebarOpen && (
                  <div
                    className="sidebar-mobile-backdrop"
                    onClick={() => setMobileSidebarOpen(false)}
                    aria-hidden="true"
                  />
                )}
                <Sidebar
                  currentView={currentView}
                  mobileOpen={mobileSidebarOpen}
                  onCloseMobile={() => setMobileSidebarOpen(false)}
                  onViewChange={(view) => {
                    if (view === 'prestamos') {
                      setPrestamosParams({ section: 'all', estado: 'todos' });
                    }
                    setCurrentView(view);
                  }}
                />

                <div className="main-wrapper">
                  <Header
                    viewTitle={activeViewTitle}
                    onOpenMobileMenu={() => setMobileSidebarOpen(true)}
                    searchTerm={searchTerm}
                    searchResetKey={searchResetKey}
                    onSearchChange={setSearchTerm}
                    placeholder={
                      currentView === 'usuarios'
                        ? 'Buscar usuario por nombre, documento, correo, cargo o sede...'
                        : currentView === 'historial'
                          ? 'Buscar en el historial por equipo, responsable o motivo...'
                          : undefined
                    }
                    onExportExcel={handleExportExcel}
                    onSync={handleSyncAndPurge}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                    onNavigate={handleNavigateFromSummary}
                  />

                  <main className="main-content">
                    <ErrorBoundary
                      resetKey={currentView}
                      onReset={() => {
                        handleClearSearch();
                        refreshFromApi({ silent: true });
                      }}
                    >
                      {/* VISTA SIMPLIFICADA PARA ROL USUARIO: MIS SOLICITUDES Y ASIGNACIONES */}
                      {currentView === 'mi-panel' && (
                        <MiPanelUsuarioView
                          items={items}
                          movements={movements}
                          sedes={sedesList}
                          onRefresh={refreshFromApi}
                        />
                      )}

                      {/* VISTA RESUMEN (ADMINISTRATIVO / SUPERVISOR / OPERADOR / COORDINADOR) */}
                      {!isUsuario && currentView === 'resumen' && (
                        <ResumenView
                          items={filteredItems}
                          allItems={items}
                          movements={filteredMovements}
                          sedes={sedesList}
                          loading={loading}
                          error={apiError}
                          isRetryingOrSlow={isRetryingOrSlow}
                          onRetry={refreshFromApi}
                          onNavigate={handleNavigateFromSummary}
                        />
                      )}

                      {/* VISTA INVENTARIO */}
                      {!isUsuario && currentView === 'inventario' && (
                        <InventarioView
                          items={items}
                          searchTerm={searchTerm}
                          onClearSearch={handleClearSearch}
                          onItemDeleted={(deletedIdOrPlaca) => {
                            const key = String(deletedIdOrPlaca || '').trim().toLowerCase();
                            if (!key) return;
                            setItems((prev) =>
                              prev.filter(
                                (it) =>
                                  String(it.id || '').trim().toLowerCase() !== key &&
                                  String(it.placa || '').trim().toLowerCase() !== key
                              )
                            );
                          }}
                          loading={loading}
                          error={apiError}
                          isRetryingOrSlow={isRetryingOrSlow}
                          onRetry={refreshFromApi}
                          onAddItem={handleAddItem}
                          onEditItem={handleEditItem}
                          onRetireItem={handleRetireItem}
                          onRegisterLoan={handleRegisterLoan}
                          initialTab={inventarioParams.tab}
                          initialStockFilter={inventarioParams.stockFilter}
                          sedes={sedesList}
                        />
                      )}

                      {/* VISTA PRESTAMOS Y ENTREGAS */}
                      {!isUsuario && currentView === 'prestamos' && (
                        <PrestamosView
                          items={filteredItems}
                          papeleriaItems={papeleriaCatalog}
                          movements={filteredMovements}
                          entregas={filteredEntregas}
                          loading={loading}
                          error={apiError}
                          isRetryingOrSlow={isRetryingOrSlow}
                          onRetry={refreshFromApi}
                          onRegisterLoan={handleRegisterLoan}
                          onRegisterDelivery={handleRegisterDelivery}
                          onRegisterMultiOperation={handleRegisterMultiOperation}
                          onReturnLoan={handleReturnLoan}
                          onReturnLoans={handleReturnLoans}
                          initialSection={prestamosParams.section}
                          initialStatusFilter={prestamosParams.estado}
                          initialSolicitudId={prestamosParams.solicitudId}
                          sedes={sedesList}
                          onSedeCreated={(nuevaSede) => {
                            const nombreSede = (nuevaSede.nombre || nuevaSede || '').trim();
                            setSedesList((prev) => {
                              const seen = new Set();
                              const res = [];
                              for (const s of [...prev, nombreSede]) {
                                const low = (s || '').trim().toLowerCase();
                                if (low && !seen.has(low)) {
                                  seen.add(low);
                                  res.push(s.trim());
                                }
                              }
                              return res;
                            });
                          }}
                          onSedeUpdated={(sedeAct) => {
                            const nombreNuevo = (sedeAct.nombre || sedeAct || '').trim();
                            const nombreViejo = (sedeAct._prevNombre || sedeAct.nombre || '').trim();
                            setSedesList((prev) => {
                              const mapped = prev.map((s) => ((s || '').trim().toLowerCase() === nombreViejo.toLowerCase() ? nombreNuevo : s));
                              const seen = new Set();
                              const res = [];
                              for (const s of mapped) {
                                const low = (s || '').trim().toLowerCase();
                                if (low && !seen.has(low)) {
                                  seen.add(low);
                                  res.push(s.trim());
                                }
                              }
                              return res;
                            });
                          }}
                        />
                      )}

                      {/* VISTA HISTORIAL */}
                      {currentView === 'historial' && (
                        <HistorialView
                          movements={filteredMovements}
                          loading={loading}
                          error={apiError}
                          isRetryingOrSlow={isRetryingOrSlow}
                          onRetry={refreshFromApi}
                        />
                      )}

                      {/* VISTA GESTIÓN DE COMPRAS (COORDINADOR / ADMINISTRADOR) */}
                      {!isUsuario && (isAdmin || isCoordinador) && currentView === 'compras' && (
                        <GestionComprasView
                          itemsInventario={items}
                          sedes={sedesList}
                          initialTab={comprasParams.tab}
                          initialSolicitudId={comprasParams.solicitudId}
                          onNavigate={handleNavigateFromSummary}
                          onRefreshInventory={() => refreshFromApi({ silent: true })}
                        />
                      )}

                      {/* VISTA MODULO DE USUARIOS (VISIBLE PARA ADMINISTRADORES Y SUPERVISORES) */}
                      {!isUsuario && (isAdmin || isSupervisor) && currentView === 'usuarios' && (
                        <UsuariosView
                          sedes={sedesList}
                          searchTerm={searchTerm}
                          busquedaGlobal={searchTerm}
                          loading={loading}
                          error={apiError}
                          isRetryingOrSlow={isRetryingOrSlow}
                          onRetry={refreshFromApi}
                        />
                      )}
                    </ErrorBoundary>
                  </main>

                  <footer className="app-footer w-full mt-auto">
                    <div style={{ padding: '16px 24px', textAlign: 'center', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Registro interno · Fundación Marina Orth · Robótica &amp; Nuevas Tecnologías · {fmtDate(today())}
                    </div>
                    <div className="h-2 w-full flex" aria-hidden="true" style={{ display: 'flex', height: '8px', width: '100%' }}>
                      <div style={{ width: '75%', backgroundColor: '#abd037' }} className="w-[75%] bg-[#abd037]" />
                      <div style={{ width: '25%', backgroundColor: '#7b2cbf' }} className="w-[25%] bg-[#7b2cbf]" />
                    </div>
                  </footer>
                </div>
              </div>
            </ProtectedRoute>
          }
        />
      </Routes>
      <DarkModeExperimentalToast
        open={showDarkModeToast}
        onClose={() => setShowDarkModeToast(false)}
        onRevertToLight={() => {
          setTheme('light');
          setShowDarkModeToast(false);
        }}
      />
    </ErrorBoundary>
  );
}

export default App;
