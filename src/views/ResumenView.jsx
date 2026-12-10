import ProgramBadge, { OFFICIAL_PROGRAMS_LIST } from '../components/ProgramBadge';
import VisorthHeroBanner from '../components/common/VisorthHeroBanner';
import { Package, AlertTriangle, RefreshCw, Clock, ShoppingCart, ClipboardCheck, MapPin } from 'lucide-react';
import { useState, useEffect } from 'react';
import { fmtDate, available, isOverdue, getDaysDiff, today } from '../services/mockData';
import inventoryApi from '../services/inventoryApi';
import { supabase } from '../services/supabase';
import catalogoPapeleriaFMO from '../data/catalogoPapeleriaFMO.json';
import { useAuth } from '../context/AuthContext';
import CoordinadorMisSolicitudesSection from '../components/coordinador/CoordinadorMisSolicitudesSection';
import ModuleConnectionState from '../components/common/ModuleConnectionState';
import InventoryDistributionCard from '../components/dashboard/InventoryDistributionCard';
import { STOCK_DEFAULTS, countEstadosStock } from '../utils/stockStatus';

export default function ResumenView({
  items = [],
  allItems = [],
  movements = [],
  sedes = [],
  loading = false,
  error = null,
  isRetryingOrSlow = false,
  onRetry,
  onNavigate,
}) {
  // Estado para KPIs rápidos desde /api/dashboard/kpis o cálculo paralelo
  const [kpisData, setKpisData] = useState(null);
  const [kpisLoading, setKpisLoading] = useState(true);
  const [catalogCounts, setCatalogCounts] = useState(null);
  const [catalogDatasets, setCatalogDatasets] = useState(null);

  // Hook de autenticación para rol Coordinador
  const { isCoordinador } = useAuth();
  const [comprasCount, setComprasCount] = useState({ pendientes: 0, aprobadas: 0, compradasMes: 0 });

  useEffect(() => {
    const fetchComprasCounts = async () => {
      try {
        const [list, invSolList] = await Promise.all([
          inventoryApi.getSolicitudesCompra().catch(() => []),
          inventoryApi.getSolicitudes().catch(() => []),
        ]);
        const comprasArr = Array.isArray(list) ? list : [];
        const invArr = Array.isArray(invSolList) ? invSolList : [];
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const pendientesCompras = comprasArr.filter((s) => {
          const est = String(s.estado || '').trim().toUpperCase();
          return est === 'PENDIENTE' || est === 'EN EVALUACIÓN' || est === 'EN EVALUACION' || est === 'EN_EVALUACION';
        }).length;
        const pendientesInv = invArr.filter((s) => {
          const est = String(s.estado || '').trim().toUpperCase();
          return est === 'PENDIENTE' || est === 'SOLICITADA' || est === 'EN EVALUACIÓN' || est === 'EN_EVALUACION';
        }).length;
        const aprobadas = comprasArr.filter((s) => {
          const est = String(s.estado || '').trim().toUpperCase();
          return est === 'APROBADA' || est === 'APROBADO' || est === 'APROBADO_COMPRA' || est === 'APROBADA PARA COMPRA';
        }).length;
        const compradasMes = comprasArr.filter((s) => {
          const est = String(s.estado || '').trim().toUpperCase();
          if (est !== 'COMPRADA' && est !== 'COMPRADO') return false;
          const f = new Date(s.fecha_compra || s.creado_en || Date.now());
          return f.getMonth() === currentMonth && f.getFullYear() === currentYear;
        }).length;
        setComprasCount({
          pendientes: pendientesCompras,
          pendientesTotal: pendientesCompras + pendientesInv,
          aprobadas,
          compradasMes,
        });
      } catch (e) {
        console.warn('Error al cargar conteos compras en resumen:', e);
      }
    };
    fetchComprasCounts();
  }, []);

  // Estados locales para consulta de tablas (alertas de stock y préstamos)
  const [localItems, setLocalItems] = useState(null);
  const [localMovements, setLocalMovements] = useState(null);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState(null);

  // 1. Carga inmediata y no bloqueante de KPIs y conteos reales de catálogo en paralelo
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const fetchKPIs = async () => {
      try {
        setKpisLoading(true);
        const [kpis, activosRes, consumiblesRes, electronicaRes, mobiliarioRes, papeleriaRes] = await Promise.all([
          inventoryApi.getDashboardKPIs().catch(() => null),
          inventoryApi.getActivos({ signal: controller.signal }).catch(() => null),
          inventoryApi.getConsumibles({ signal: controller.signal }).catch(() => null),
          inventoryApi.getEquiposElectronica({ signal: controller.signal }).catch(() => null),
          inventoryApi.getMobiliario({ signal: controller.signal }).catch(() => null),
          (async () => {
            try {
              if (supabase) {
                let query = supabase.from('papeleria').select('*').order('id', { ascending: true });
                if (typeof query.abortSignal === 'function') {
                  query = query.abortSignal(controller.signal);
                }
                const { data, error: papErr } = await query;
                if (!papErr && Array.isArray(data) && data.length > 0) return data;
              }
            } catch (_) {}
            return Array.isArray(catalogoPapeleriaFMO) ? catalogoPapeleriaFMO : [];
          })(),
        ]);
        if (!isMounted || controller.signal.aborted) return;

        if (kpis && typeof kpis === 'object') {
          setKpisData(kpis);
        }
        const activosArr = Array.isArray(activosRes) ? activosRes : [];
        const isPapeleriaItem = (c) => {
          if (!c) return false;
          const cat = String(c.categoria || c.category || '').trim();
          const sub = String(c.subtipo || '').toLowerCase();
          const idStr = String(c.id || '').toLowerCase();
          return cat === 'Papelería' || sub === 'papeleria' || idStr.startsWith('pape');
        };
        const consumiblesArr = Array.isArray(consumiblesRes)
          ? consumiblesRes.filter((c) => {
            if (!c) return false;
            const cat = String(c.categoria || c.category || '').trim();
            return cat !== 'Mobiliario' && !isPapeleriaItem(c);
          })
          : [];
        const papeleriaFromConsumibles = Array.isArray(consumiblesRes)
          ? consumiblesRes.filter(isPapeleriaItem)
          : [];
        const papeleriaDirect = Array.isArray(papeleriaRes) ? papeleriaRes : [];
        const papeleriaMap = new Map();
        [...papeleriaDirect, ...papeleriaFromConsumibles].forEach((p, idx) => {
          if (!p) return;
          const key = String(p.id ?? `pape-${idx}`).trim().toLowerCase();
          if (!papeleriaMap.has(key)) {
            papeleriaMap.set(key, p);
          }
        });
        const papeleriaArr = Array.from(papeleriaMap.values());
        const electronicaArr = Array.isArray(electronicaRes) ? electronicaRes : [];
        const mobiliarioArr = Array.isArray(mobiliarioRes) ? mobiliarioRes : [];
        const sumUnits = (arr, field) =>
          arr.reduce((acc, r) => acc + Math.max(0, Number(r?.[field] ?? 0) || 0), 0);
        const parseSafeQty = (val, fallback = 1) => {
          if (val === undefined || val === null || val === '') return fallback;
          const n = Number(val);
          return Number.isFinite(n) ? Math.max(0, n) : fallback;
        };

        setCatalogCounts({
          equipos: activosArr.length,
          consumibles: consumiblesArr.length,
          consumiblesUnits: sumUnits(consumiblesArr, 'disponible'),
          papeleriaRows: papeleriaArr.length,
          papeleriaUnits: papeleriaArr.reduce(
            (acc, r) => acc + parseSafeQty(r?.disponible ?? r?.quantity, 0),
            0
          ),
          electronicaRows: electronicaArr.length,
          electronicaUnits: electronicaArr.reduce((acc, r) => acc + parseSafeQty(r?.cantidad, 1), 0),
          mobiliarioRows: mobiliarioArr.length,
          mobiliarioUnits: mobiliarioArr.reduce((acc, r) => acc + parseSafeQty(r?.cantidad, 1), 0),
        });
        setCatalogDatasets({
          activos: activosArr,
          electronica: electronicaArr,
          consumibles: consumiblesArr,
          papeleria: papeleriaArr,
          mobiliario: mobiliarioArr,
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('No se pudo cargar KPIs ligeros de inmediato:', err.message);
        }
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setKpisLoading(false);
        }
      }
    };

    fetchKPIs();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  // 2. Consulta automática en segundo plano para poblar tablas de stock y préstamos
  useEffect(() => {
    let isMounted = true;
    const fetchDirect = async () => {
      try {
        setLocalLoading(true);
        setLocalError(null);
        if (onRetry) {
          await onRetry();
        } else {
          const [activosData, electronicaData, consumiblesData, prestamosData] = await Promise.all([
            inventoryApi.getActivos(),
            inventoryApi.getEquiposElectronica().catch(() => []),
            inventoryApi.getConsumibles(),
            inventoryApi.getPrestamos(),
          ]);

          if (!isMounted) return;

          const loadedItems = [];
          if (Array.isArray(consumiblesData)) {
            consumiblesData.forEach((c) => {
              const disp = Number(c.disponible) || 0;
              const min = Number(c.minimo) ?? 5;
              loadedItems.push({
                id: c.id,
                material: c.material || c.name || '',
                name: c.material || c.name || '',
                categoria: c.categoria || 'Robótica',
                category: c.categoria || 'Robótica',
                disponible: disp,
                quantity: disp,
                minimo: min,
                minStock: min,
                ubicacion: c.ubicacion || 'Oficina FMO',
                location: c.ubicacion || 'Oficina FMO',
                itemType: 'consumible',
                dateAdded: c.created_at ? c.created_at.split('T')[0] : today(),
              });
            });
          }

          if (Array.isArray(activosData)) {
            activosData.forEach((a) => {
              loadedItems.push({
                id: `eq-${a.id || a.placa}`,
                name: a.nombre,
                category: a.marca || 'Equipos de Cómputo',
                itemType: 'equipo',
                location: a.sede ? `Sede ${a.sede}` : 'Bodega Medellín',
                sede: a.sede || 'Medellín',
                minStock: 1,
                quantity: 0,
                units: [
                  {
                    code: a.placa,
                    placa: a.placa,
                    model: a.modelo || a.marca || 'Estándar',
                    serial: a.serial || '—',
                    sede: a.sede || 'Medellín',
                    status: a.estado === 'En campo' ? 'prestado' : (a.estado || 'disponible').toLowerCase(),
                    responsable: a.custodio || (a.estado === 'En campo' ? 'Custodio Temporal' : 'Bodega Central'),
                  },
                ],
                dateAdded: a.created_at ? a.created_at.split('T')[0] : today(),
              });
            });
          }

          if (Array.isArray(electronicaData)) {
            electronicaData.forEach((e) => {
              loadedItems.push({
                id: `ele-${e.id || e.placa}`,
                name: e.nombre,
                category: e.subcategoria || 'Instrumentación',
                itemType: 'electronica',
                location: e.ubicacion || e.sede || 'Medellín',
                sede: e.sede || 'Medellín',
                minStock: 1,
                quantity: 1,
                units: [
                  {
                    code: e.placa,
                    placa: e.placa,
                    model: e.modelo || e.marca || 'Estándar',
                    serial: e.serial || '—',
                    sede: e.sede || 'Medellín',
                    status: (e.estado || 'disponible').toLowerCase(),
                    responsable: e.responsable || 'Bodega Central',
                  },
                ],
                dateAdded: e.fecha_adquisicion || today(),
              });
            });
          }

          const loadedMovs = [];
          if (Array.isArray(prestamosData)) {
            prestamosData.forEach((p) => {
              loadedMovs.push({
                id: `mov-db-${p.id}`,
                dbId: p.id,
                type: 'prestamo',
                itemId: p.placa_activo,
                itemName: p.nombre_activo || `Activo (${p.placa_activo})`,
                qty: 1,
                unitCodes: [p.placa_activo],
                person: p.solicitante,
                sede: p.sede,
                motive: p.motivo || 'Préstamo operativo',
                date: p.fecha_salida ? p.fecha_salida.split('T')[0] : today(),
                expectedReturn: p.fecha_devolucion_esperada ? p.fecha_devolucion_esperada.split('T')[0] : null,
                returnedDate: p.fecha_devolucion_real ? p.fecha_devolucion_real.split('T')[0] : null,
                status: p.estado === 'Devuelto' ? 'cerrado' : 'activo',
              });
            });
          }

          setLocalItems(loadedItems);
          setLocalMovements(loadedMovs);
        }
      } catch (err) {
        if (isMounted) {
          setLocalError(err.message || 'Error al consultar Supabase');
        }
      } finally {
        if (isMounted) {
          setLocalLoading(false);
        }
      }
    };

    fetchDirect();

    return () => {
      isMounted = false;
    };
  }, []);

  const effectiveItems = localItems !== null ? localItems : items;
  const effectiveMovements = localMovements !== null ? localMovements : movements;
  const effectiveLoading = localLoading || loading;
  const effectiveError = localError || error;

  // 1. Filtrado para alertas de stock (disponible <= minStock)
  const lowStockItems = effectiveItems.filter((it) => available(it) <= (it.minStock || 0));
  // Limitar a las 5 alertas más críticas (menor disponibilidad primero)
  const alertasVisibles = [...lowStockItems]
    .sort((a, b) => available(a) - available(b))
    .slice(0, 5);

  // 2. Préstamos activos y vencidos
  const activeLoans = effectiveMovements.filter((m) => m.type === 'prestamo' && m.status === 'activo');
  const overdueLoans = activeLoans.filter(isOverdue);
  // Limitar a los 5 préstamos prioritarios (vencidos primero, luego próximos a vencer)
  const prestamosVisibles = [...activeLoans]
    .sort((a, b) => {
      const aOverdue = isOverdue(a);
      const bOverdue = isOverdue(b);
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      return new Date(a.expectedReturn || '9999-12-31') - new Date(b.expectedReturn || '9999-12-31');
    })
    .slice(0, 5);

  // Conteo real sin filtrar ni paginar: Equipos Tecnológicos (unidades) + Consumibles de Robótica
  const unfilteredCatalog = Array.isArray(allItems) && allItems.length > 0
    ? allItems
    : (localItems !== null ? localItems : effectiveItems);

  const computedCatalogCounts = (() => {
    if (!Array.isArray(unfilteredCatalog) || unfilteredCatalog.length === 0) return null;
    let equiposCount = 0;
    let consumiblesCount = 0;
    unfilteredCatalog.forEach((it) => {
      if (!it) return;
      const cat = String(it.categoria || it.category || '').trim();
      const sub = String(it.subtipo || '').toLowerCase();
      const idStr = String(it.id || '').toLowerCase();
      if (it.itemType === 'equipo' && cat !== 'Mobiliario') {
        equiposCount += Array.isArray(it.units) && it.units.length > 0 ? it.units.length : 1;
      } else if (
        it.itemType === 'consumible' &&
        cat !== 'Papelería' &&
        cat !== 'Mobiliario' &&
        sub !== 'papeleria' &&
        !idStr.startsWith('pape')
      ) {
        consumiblesCount += 1;
      }
    });
    return { equipos: equiposCount, consumibles: consumiblesCount };
  })();

  const totalEquiposCount = computedCatalogCounts
    ? computedCatalogCounts.equipos
    : (catalogCounts ? catalogCounts.equipos : 0);
  const totalConsumiblesCount = computedCatalogCounts
    ? computedCatalogCounts.consumibles
    : (catalogCounts ? catalogCounts.consumibles : 0);

  // Valores finales de métricas calculados con suma real (Equipos Tecnológicos + Consumibles de Robótica)
  const totalItemsCount =
    (catalogCounts || computedCatalogCounts)
      ? totalEquiposCount + totalConsumiblesCount
      : (kpisData?.totalItems !== undefined ? kpisData.totalItems : 0);
  const stockCriticoCount = kpisData?.stockCritico !== undefined ? kpisData.stockCritico : lowStockItems.length;
  const prestamosActivosCount = kpisData?.prestamosActivos !== undefined ? kpisData.prestamosActivos : activeLoans.length;
  const prestamosVencidosCount = kpisData?.prestamosVencidos !== undefined ? kpisData.prestamosVencidos : overdueLoans.length;
  const showKpiSkeleton = kpisLoading && !catalogCounts && !computedCatalogCounts && kpisData === null && effectiveItems.length === 0;

  if (effectiveError && !kpisData && effectiveItems.length === 0) {
    return (
      <div className="resumen-container">
        <ModuleConnectionState
          mode="error"
          onRetry={onRetry}
        />
      </div>
    );
  }

  if ((loading || localLoading) && !kpisData && effectiveItems.length === 0) {
    return (
      <div className="resumen-container">
        <ModuleConnectionState
          mode="loading"
          isRetryingOrSlow={isRetryingOrSlow}
        />
      </div>
    );
  }

  const heroKpis = [
    {
      key: 'activos',
      label: 'Activos Fijos',
      value: totalEquiposCount,
      sub: 'Equipos tecnológicos',
      loading: showKpiSkeleton,
      onClick: () => onNavigate && onNavigate('inventario', { tab: 'equipos', stockFilter: 'todos' }),
    },
    {
      key: 'campo',
      label: 'En Campo',
      value: prestamosActivosCount,
      sub: 'Préstamos activos',
      loading: showKpiSkeleton,
      onClick: () => onNavigate && onNavigate('prestamos', { section: 'prestamos', estado: 'Activo' }),
    },
    {
      key: 'electronica',
      label: 'Equipos Electrónica',
      value: catalogCounts?.electronicaUnits ?? 0,
      sub: `${catalogCounts?.electronicaRows ?? 0} referencias`,
      loading: kpisLoading && !catalogCounts,
      onClick: () => onNavigate && onNavigate('inventario', { tab: 'electronica' }),
    },
    {
      key: 'consumibles',
      label: 'Consumibles',
      value: catalogCounts?.consumiblesUnits ?? totalConsumiblesCount,
      sub: `${totalConsumiblesCount} insumos`,
      loading: showKpiSkeleton,
      onClick: () => onNavigate && onNavigate('inventario', { tab: 'consumibles', stockFilter: 'todos' }),
    },
    {
      key: 'mobiliario',
      label: 'Mobiliario',
      value: catalogCounts?.mobiliarioUnits ?? 0,
      sub: `${catalogCounts?.mobiliarioRows ?? 0} registros`,
      loading: kpisLoading && !catalogCounts,
      onClick: () => onNavigate && onNavigate('inventario', { tab: 'mobiliario' }),
    },
    {
      key: 'solicitudes',
      label: 'Solicitudes Pendientes',
      value: comprasCount.pendientesTotal ?? comprasCount.pendientes,
      sub: 'Por gestionar',
      loading: false,
      onClick: () => onNavigate && onNavigate('compras', { tab: 'pendientes' }),
    },
  ];

  const consumiblesResumenStock = effectiveItems.filter(
    (it) => it && it.itemType === 'consumible' && it.categoria !== 'Papelería' && it.categoria !== 'Mobiliario'
  );
  const resumenStockCounts = countEstadosStock(consumiblesResumenStock, STOCK_DEFAULTS.consumibles);
  const resumenStockAlertFilter = resumenStockCounts.agotado > 0 ? 'agotado' : 'bajo';

  const metricCards = isCoordinador
    ? [
      {
        key: 'eval',
        label: 'Solicitudes por Evaluar',
        value: comprasCount.pendientes,
        badge: 'Etapa 1',
        icon: <Clock size={22} />,
        iconBg: '#7B2CBF',
        iconColor: '#FFFFFF',
        onClick: () => onNavigate && onNavigate('compras', { tab: 'pendientes' }),
      },
      {
        key: 'apro',
        label: 'Aprobadas para Compra',
        value: comprasCount.aprobadas,
        badge: 'Etapa 2',
        icon: <ClipboardCheck size={22} />,
        iconBg: '#013A53',
        iconColor: '#FFFFFF',
        onClick: () => onNavigate && onNavigate('compras', { tab: 'aprobadas' }),
      },
      {
        key: 'mes',
        label: 'Compradas en el Mes',
        value: comprasCount.compradasMes,
        badge: 'Etapa 3',
        icon: <ShoppingCart size={22} />,
        iconBg: '#ABD037',
        iconColor: '#013A53',
        onClick: () => onNavigate && onNavigate('compras', { tab: 'compradas' }),
      },
      {
        key: 'stock',
        label: 'Alertas de Stock Mínimo',
        value: stockCriticoCount,
        badge: stockCriticoCount > 0 ? `${stockCriticoCount} críticos` : 'Óptimo',
        icon: <AlertTriangle size={22} />,
        iconBg: stockCriticoCount > 0 ? '#EF4625' : '#ABD037',
        iconColor: stockCriticoCount > 0 ? '#FFFFFF' : '#013A53',
        onClick: () => onNavigate && onNavigate('inventario', { tab: 'consumibles', stockFilter: resumenStockAlertFilter }),
      },
    ]
    : [
      {
        key: 'total',
        label: 'Materiales y Equipos Registrados',
        value: totalItemsCount,
        badge: `${totalEquiposCount} equipos · ${totalConsumiblesCount} insumos`,
        icon: <Package size={22} />,
        iconBg: '#7B2CBF',
        iconColor: '#FFFFFF',
        onClick: () => onNavigate && onNavigate('inventario', { tab: 'equipos', stockFilter: 'todos' }),
      },
      {
        key: 'stock',
        label: 'Alertas de Stock Mínimo',
        value: stockCriticoCount,
        badge: stockCriticoCount > 0 ? `${stockCriticoCount} por reabastecer` : 'Stock óptimo',
        icon: <AlertTriangle size={22} />,
        iconBg: stockCriticoCount > 0 ? '#EF4625' : '#ABD037',
        iconColor: stockCriticoCount > 0 ? '#FFFFFF' : '#013A53',
        onClick: () => onNavigate && onNavigate('inventario', { tab: 'consumibles', stockFilter: resumenStockAlertFilter }),
      },
      {
        key: 'activos',
        label: 'Préstamos Activos en Campo',
        value: prestamosActivosCount,
        badge: 'En campo',
        icon: <RefreshCw size={22} />,
        iconBg: '#013A53',
        iconColor: '#FFFFFF',
        onClick: () => onNavigate && onNavigate('prestamos', { section: 'prestamos', estado: 'Activo' }),
      },
      {
        key: 'vencidos',
        label: 'Préstamos Vencidos',
        value: prestamosVencidosCount,
        badge: prestamosVencidosCount > 0 ? 'Acción requerida' : 'Al día',
        icon: <Clock size={22} />,
        iconBg: '#ABD037',
        iconColor: '#013A53',
        onClick: () => onNavigate && onNavigate('prestamos', { section: 'prestamos', estado: 'Vencido' }),
      },
    ];

  return (
    <div className="resumen-container">
      {/* HERO BANNER ESTILO VISORTH */}
      <VisorthHeroBanner
        eyebrow="PANORAMA GENERAL · SIGA-FMO"
        title={isCoordinador ? 'Gestión de Proyectos y Compras STEAM' : 'Panorama de Inventario Institucional'}
        subtitle="Control unificado de activos tecnológicos, electrónica, consumibles, mobiliario y préstamos en todas las sedes."
        kpis={heroKpis}
      />

      {/* PANEL ANALÍTICO INTERACTIVO DE INVENTARIO (4 PESTAÑAS) */}
      <InventoryDistributionCard
        counts={catalogCounts || {}}
        datasets={catalogDatasets}
        sedes={sedes}
        loading={kpisLoading && !catalogCounts}
        onNavigate={onNavigate}
      />

      {/* TARJETAS MÉTRICAS EN CUADRÍCULA DE 2 COLUMNAS */}
      <div className="visorth-metric-grid">
        {metricCards.map((card) => (
          <div
            key={card.key}
            role="button"
            tabIndex={0}
            onClick={card.onClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') card.onClick();
            }}
            className="visorth-metric-card"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: 0 }}>
              <div
                className="visorth-metric-icon"
                style={{ backgroundColor: card.iconBg, color: card.iconColor }}
                aria-hidden="true"
              >
                {card.icon}
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="visorth-metric-value mono-num">
                  {showKpiSkeleton ? '…' : card.value}
                </div>
                <div className="visorth-metric-label">{card.label}</div>
              </div>
            </div>
            <span
              className="pill"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--text-dim)',
                whiteSpace: 'nowrap',
              }}
            >
              {card.badge}
            </span>
          </div>
        ))}
      </div>

      {/* BLOQUE PROGRAMAS Y ÁREAS FMO (6 PROGRAMAS OFICIALES) */}
      <section style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-h)' }}>
              Programas y Áreas FMO
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-dim)' }}>
              Identidad oficial de los 6 programas educativos de la Fundación Marina Orth
            </p>
          </div>
        </div>

        <div className="fmo-programs-grid">
          {OFFICIAL_PROGRAMS_LIST.map((prog) => {
            const targetTab =
              prog.key === 'ROB'
                ? 'consumibles'
                : prog.key === 'TL'
                  ? 'papeleria'
                  : 'equipos';
            return (
              <div
                key={prog.key}
                role="button"
                tabIndex={0}
                onClick={() => onNavigate && onNavigate('inventario', { tab: targetTab })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onNavigate && onNavigate('inventario', { tab: targetTab });
                  }
                }}
                className="fmo-program-card"
                style={{ borderTop: `3px solid ${prog.hex}` }}
                title={`Explorar ${prog.name} en Inventario`}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <ProgramBadge program={prog.key} variant="circle" size={38} />
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      backgroundColor: prog.soft_bg,
                      color: prog.textOnSoft,
                      border: `1px solid ${prog.hex}44`,
                    }}
                  >
                    {prog.key}
                  </span>
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-h)', lineHeight: 1.3 }}>
                  {prog.name}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECCIÓN EXCLUSIVA PARA COORDINADOR: MIS SOLICITUDES DE PRÉSTAMO Y ACTIVOS ASIGNADOS */}
      {isCoordinador && (
        <CoordinadorMisSolicitudesSection
          items={effectiveItems}
          movements={effectiveMovements}
          sedes={sedes}
        />
      )}

      {/* TABLA 1: ALERTAS DE STOCK */}
      <section className="font-['Poppins',sans-serif]">
        <div className="mb-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight text-[#013A52] dark:text-white m-0">
              Alertas de stock
            </h2>
            {lowStockItems.length > 0 && (
              <span className="alerta-badge-total text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5] dark:border-[#991B1B] whitespace-nowrap">
                {lowStockItems.length} por reabastecer
              </span>
            )}
          </div>
          <p className="text-xs font-normal text-slate-500 dark:text-slate-400 mt-1 mb-0">
            Monitoreo en tiempo real de consumibles y equipos con existencias bajas
          </p>
        </div>

        <div className="panel table-responsive overflow-hidden">
          {effectiveLoading && effectiveItems.length === 0 ? (
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '36px', width: '100%' }} />
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '32px', width: '100%' }} />
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '32px', width: '100%' }} />
            </div>
          ) : lowStockItems.length === 0 ? (
            <div className="empty">
              <span>✅</span> Todos los materiales y equipos se encuentran por encima de su stock de seguridad.
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-b-2 border-[#ABD037]">
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Código / Material
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Categoría
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Disponible
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Mínimo
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Ubicación / Sede
                  </th>
                  <th className="py-3 px-4 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {alertasVisibles.map((it) => {
                  const disp = available(it);
                  const min = it.minStock || 0;
                  const isCritical = disp === 0;

                  return (
                    <tr
                      key={it.id}
                      className={`transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50 ${isCritical ? 'alerta-row-critical bg-[#FEF2F2]/60 dark:bg-[#450A0A]/20' : ''
                        }`}
                    >
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex flex-col gap-0.5">
                          <strong className="text-[13.5px] font-semibold text-[#013A52] dark:text-slate-100 leading-snug">
                            {it.name}
                          </strong>
                          {it.codigoItem && (
                            <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                              {it.codigoItem}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <ProgramBadge program={it.category || 'General'} variant="line" size={18} />
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <span
                          className={`inline-flex justify-center min-w-[64px] px-2.5 py-1 rounded-lg text-xs tabular-nums ${isCritical
                            ? 'alerta-qty-zero bg-[#FEE2E2] text-[#991B1B] border border-[#F87171] dark:bg-[#7F1D1D]/70 dark:text-[#FECACA] dark:border-[#EF4444] font-bold'
                            : 'alerta-qty-low bg-[#FEF2F2] text-[#DC2626] border border-[#FCA5A5] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5] dark:border-[#B91C1C] font-semibold'
                            }`}
                        >
                          {disp} {it.unit && it.unit !== 'und' ? it.unit : (disp === 1 ? 'ud.' : 'uds.')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {min} {it.unit && it.unit !== 'und' ? it.unit : (min === 1 ? 'ud.' : 'uds.')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                            <MapPin size={12} style={{ color: '#6D6E71', flexShrink: 0 }} />
                            <span>{it.location || '—'}</span>
                          </span>
                          {it.sede && (
                            <span className="alerta-sede-subtext whitespace-nowrap">
                              {it.sede}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        {isCritical ? (
                          <span className="alerta-estado-sin-stock inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-3 py-1 rounded-full whitespace-nowrap bg-[#DC2626] text-white border border-[#B91C1C] dark:bg-[#B91C1C] dark:text-white">
                            <span className="w-1.5 h-1.5 rounded-full bg-white" aria-hidden="true" />
                            <span>Sin stock</span>
                          </span>
                        ) : (
                          <span className="alerta-estado-stock-bajo inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-3 py-1 rounded-full whitespace-nowrap bg-[#FEF2F2] text-[#DC2626] border border-[#F87171] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5] dark:border-[#DC2626]">
                            <span>Stock bajo</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {lowStockItems.length > 5 && (
            <div className="flex flex-wrap justify-between items-center gap-3 px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Mostrando las <strong className="font-semibold text-slate-700 dark:text-slate-200">5</strong> alertas más críticas de{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">{lowStockItems.length}</strong> registradas.
              </span>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventario')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#013A52] dark:text-[#ABD037] border border-slate-200 dark:border-slate-700 hover:border-[#013A52] dark:hover:border-[#ABD037] rounded-xl px-4 py-2 transition-all cursor-pointer bg-transparent"
                >
                  Ver inventario completo →
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* TABLA 2: PRÉSTAMOS QUE REQUIEREN SEGUIMIENTO */}
      <section>
        <div className="section-header">
          <h2>
            <span>Préstamos que requieren seguimiento</span>
            {activeLoans.length > 0 && (
              <span className="pill prestado ml-3" style={{ marginLeft: '12px' }}>
                {activeLoans.length} en curso
              </span>
            )}
          </h2>
          <span className="section-subtitle">
            Control de equipos en sedes, municipios y formadores de la Fundación Marina Orth
          </span>
        </div>

        <div className="panel table-responsive">
          {effectiveLoading && effectiveMovements.length === 0 ? (
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '36px', width: '100%' }} />
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '32px', width: '100%' }} />
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '32px', width: '100%' }} />
            </div>
          ) : activeLoans.length === 0 ? (
            <div className="empty">
              <span>📋</span> {effectiveMovements.length === 0 ? 'No hay registros de préstamos en la base de datos.' : 'No hay préstamos activos pendientes en este momento.'}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Elemento</th>
                  <th>Placas / Unidades</th>
                  <th>Responsable</th>
                  <th>Sede / Municipio</th>
                  <th>Fecha de salida</th>
                  <th>Devolución esperada</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {prestamosVisibles.map((m) => {
                  const overdue = isOverdue(m);
                  const daysDiff = getDaysDiff(m.expectedReturn);

                  return (
                    <tr
                      key={m.id}
                      className={overdue ? 'row-overdue' : 'row-active'}
                    >
                      <td>
                        <div className="item-cell">
                          <strong className="item-title">{m.itemName}</strong>
                          {m.motive && (
                            <span className="item-motive" title={m.motive}>
                              {m.motive}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="units-tags">
                          {(m.unitCodes && m.unitCodes.length > 0) ? (
                            m.unitCodes.map((code) => (
                              <span key={code} className="unit-tag mono-num">
                                {code}
                              </span>
                            ))
                          ) : (
                            <span className="mono-num">{m.qty} {Number(m.qty) === 1 ? 'ud.' : 'uds.'}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="person-cell">
                          <span className="person-name">{m.person}</span>
                        </div>
                      </td>
                      <td>
                        <span className="sede-badge municipal">
                          {m.sede || 'Medellín'}
                        </span>
                      </td>
                      <td className="mono-num">{fmtDate(m.date)}</td>
                      <td>
                        <div className="date-cell">
                          {m.expectedReturn ? (
                            <>
                              <span className="mono-num">{fmtDate(m.expectedReturn)}</span>
                              {overdue ? (
                                <span className="delay-text delay-overdue">
                                  Retraso de {Math.abs(daysDiff || 0)} día{Math.abs(daysDiff || 0) !== 1 ? 's' : ''}
                                </span>
                              ) : daysDiff !== null && daysDiff >= 0 ? (
                                <span className="delay-text delay-ok">
                                  {daysDiff === 0 ? 'Vence hoy' : `Faltan ${daysDiff} días`}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--text-muted, #94a3b8)', fontStyle: 'italic' }}>
                              Sin fecha pactada
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${overdue ? 'vencido' : 'prestado'}`}>
                          {overdue ? '⚠️ Vencido' : '● Al día'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {activeLoans.length > 5 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 18px',
                borderTop: '1px solid var(--border)',
                background: 'rgba(255, 255, 255, 0.02)',
                fontSize: '0.88rem',
              }}
            >
              <span style={{ color: 'var(--text-dim)' }}>
                Mostrando los <strong>5</strong> préstamos más urgentes de <strong>{activeLoans.length}</strong> activos.
              </span>
              {onNavigate && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('prestamos')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  Ver todos los préstamos →
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
