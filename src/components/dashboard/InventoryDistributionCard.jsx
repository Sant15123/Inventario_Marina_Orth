import React, { useEffect, useMemo, useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
} from 'recharts';
import {
  PieChart as PieChartIcon,
  Layers,
  MapPin,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { resolveNormalizedSede } from '../../utils/sedeUtils';
import { resolveProgramaFMO, stripAccentsLower } from '../../utils/programaFmoUtils';

export { resolveProgramaFMO };

const MODULE_COLORS = {
  tecnologicos: '#00ABCC',
  electronica: '#103B56',
  consumibles: '#7B2CBF',
  papeleria: '#F9B217',
  mobiliario: '#ABD037',
};

const PROGRAM_SPECS = [
  { key: 'NT', name: 'Nuevas Tecnologías', shortName: 'Nuevas Tec.', color: '#00ABCC' },
  { key: 'ROB', name: 'Robótica', shortName: 'Robótica', color: '#103B56' },
  { key: 'TL', name: 'TeachLabs', shortName: 'TeachLabs', color: '#73479C' },
  { key: 'HSPV', name: 'Habilidades para la Vida', shortName: 'HSPV', color: '#F9B217' },
  { key: 'INGLES', name: 'Inglés', shortName: 'Inglés', color: '#EF4625' },
  { key: 'BE', name: 'Becas', shortName: 'Becas', color: '#ABD037' },
  { key: 'GENERAL', name: 'General / Institucional', shortName: 'General', color: '#7B2CBF' },
];

const TAB_CONFIG = {
  modulos: {
    id: 'modulos',
    label: 'Módulos',
    icon: PieChartIcon,
    title: 'Distribución del Inventario por Módulo',
    subtitle: 'Participación actual en el catálogo institucional',
  },
  programas: {
    id: 'programas',
    label: 'Programas FMO',
    icon: Layers,
    title: 'Inventario por Programa FMO',
    subtitle: 'Volumen de recursos asignados a cada línea educativa de la Fundación',
  },
  sedes: {
    id: 'sedes',
    label: 'Sedes',
    icon: MapPin,
    title: 'Distribución Operativa por Sede',
    subtitle: 'Disponibilidad en bodega y préstamos en campo por municipio o sede',
  },
  stock: {
    id: 'stock',
    label: 'Stock crítico',
    icon: AlertTriangle,
    title: 'Alertas de Stock Crítico (Top 8)',
    subtitle: 'Consumibles de robótica, papelería y equipos de electrónica bajo umbral mínimo',
  },
};

const STOCK_SECTIONS = [
  {
    id: 'todas',
    label: 'Todas',
    emptyTarget: 'el inventario monitoreado',
    subtitle: 'Consumibles de robótica, papelería y equipos de electrónica bajo umbral mínimo',
    accent: '#7B2CBF',
    activeText: '#FFFFFF',
  },
  {
    id: 'robotica',
    label: 'Consumibles de Robótica',
    emptyTarget: 'Consumibles de Robótica',
    subtitle: 'Insumos de Robótica con stock disponible menor o igual al mínimo requerido',
    accent: '#7B2CBF',
    activeText: '#FFFFFF',
  },
  {
    id: 'papeleria',
    label: 'Papelería',
    emptyTarget: 'Papelería',
    subtitle: 'Materiales de Papelería con stock disponible menor o igual al mínimo requerido',
    accent: '#F9B217',
    activeText: '#013A53',
  },
  {
    id: 'electronica',
    label: 'Equipos de Electrónica',
    emptyTarget: 'Equipos de Electrónica',
    subtitle: 'Referencias de Electrónica bajo mínimo o con ≤ 2 unidades disponibles',
    accent: '#103B56',
    activeText: '#FFFFFF',
  },
];

function parseSafeQty(val, fallback = 1) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function classifySedeStatus(item) {
  const st = stripAccentsLower(item?.estado || item?.status || 'disponible');
  if (st.includes('campo') || st.includes('prest') || st.includes('asignad')) {
    return 'enCampo';
  }
  if (
    st.includes('manten') ||
    st.includes('repar') ||
    st.includes('baja') ||
    st.includes('danad') ||
    st.includes('malo') ||
    st.includes('inactiv')
  ) {
    return 'mantenimiento';
  }
  return 'disponible';
}

function truncateAxisLabel(value, maxLen = 17) {
  const s = String(value || '').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1)}…`;
}

function useIsDarkTheme() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === 'undefined') return false;
    const root = document.documentElement;
    return root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark');
  });

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const root = document.documentElement;
    const sync = () => {
      setIsDark(root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark'));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

function getTooltipBoxStyle(isDark) {
  return {
    backgroundColor: isDark ? '#1F1633' : '#FFFFFF',
    border: `1px solid ${isDark ? '#352654' : '#E5E7EB'}`,
    borderRadius: '12px',
    padding: '10px 14px',
    boxShadow: isDark
      ? '0 12px 28px -5px rgba(0, 0, 0, 0.55)'
      : '0 10px 25px -5px rgba(15, 23, 42, 0.16)',
    color: isDark ? '#F8FAFC' : '#013A53',
    fontFamily: "'Poppins', sans-serif",
    minWidth: '180px',
  };
}

function CustomDonutTooltip({ active, payload, total, isDark }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0.0';
  const dimColor = isDark ? '#CBD5E1' : '#6D6E71';
  const strongColor = isDark ? '#F8FAFC' : '#013A53';

  return (
    <div style={getTooltipBoxStyle(isDark)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
        <span
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '9999px',
            backgroundColor: entry.color,
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: '12px', fontWeight: 700 }}>{entry.name}</span>
      </div>
      <div style={{ fontSize: '12.5px', color: dimColor, fontWeight: 600 }}>
        {Number(entry.value || 0).toLocaleString('es-CO')}{' '}
        <span style={{ color: strongColor, fontWeight: 700 }}>({pct}%)</span>
      </div>
    </div>
  );
}

const BREAKDOWN_LABELS = {
  referencias: {
    activos: ['equipo tec.', 'equipos tec.'],
    equipos_electronica: ['equipo de electrónica', 'equipos de electrónica'],
    consumibles: ['consumible', 'consumibles'],
    papeleria: ['papelería', 'papelería'],
    mobiliario: ['mobiliario', 'mobiliario'],
  },
  unidades: {
    activos: ['ud. tec.', 'uds. tec.'],
    equipos_electronica: ['ud. electrónica', 'uds. electrónica'],
    consumibles: ['ud. consumibles', 'uds. consumibles'],
    papeleria: ['ud. papelería', 'uds. papelería'],
    mobiliario: ['ud. mobiliario', 'uds. mobiliario'],
  },
};

function CustomProgramTooltip({ active, payload, total, metricMode, isDark }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0.0';
  const dimColor = isDark ? '#CBD5E1' : '#6D6E71';
  const strongColor = isDark ? '#F8FAFC' : '#013A53';
  const modeLabels = metricMode === 'unidades' ? BREAKDOWN_LABELS.unidades : BREAKDOWN_LABELS.referencias;
  const breakdownParts = Object.entries(entry.breakdown || {})
    .filter(([, count]) => count > 0)
    .map(([modKey, count]) => {
      const [singular, plural] = modeLabels[modKey] || ['ítem', 'ítems'];
      return `${Number(count).toLocaleString('es-CO')} ${count === 1 ? singular : plural}`;
    });

  return (
    <div style={{ ...getTooltipBoxStyle(isDark), maxWidth: '280px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
        <span
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '3px',
            backgroundColor: entry.color,
            flexShrink: 0,
          }}
        />
        <span style={{ fontSize: '12px', fontWeight: 700 }}>{entry.name}</span>
      </div>
      <div style={{ fontSize: '12.5px', color: dimColor, fontWeight: 600 }}>
        {Number(entry.value || 0).toLocaleString('es-CO')}{' '}
        {metricMode === 'unidades' ? 'unidades' : 'referencias'}{' '}
        <span style={{ color: strongColor, fontWeight: 700 }}>({pct}%)</span>
      </div>
      {breakdownParts.length > 0 && (
        <div
          style={{
            marginTop: '6px',
            paddingTop: '6px',
            borderTop: `1px dashed ${isDark ? '#352654' : '#E5E7EB'}`,
            fontSize: '11px',
            lineHeight: 1.4,
            color: dimColor,
            fontWeight: 500,
          }}
        >
          {breakdownParts.join(' + ')}
        </div>
      )}
    </div>
  );
}

function CustomSedeTooltip({ active, payload, isDark }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const dimColor = isDark ? '#CBD5E1' : '#6D6E71';
  const strongColor = isDark ? '#F8FAFC' : '#013A53';
  const rows = [
    { label: 'Disponible / Bodega', value: entry.disponible, color: '#7B2CBF' },
    { label: 'En campo / Prestado', value: entry.enCampo, color: '#00ABCC' },
    ...(entry.mantenimiento > 0
      ? [{ label: 'Mantenimiento / Otros', value: entry.mantenimiento, color: '#F9B217' }]
      : []),
  ];

  return (
    <div style={{ ...getTooltipBoxStyle(isDark), minWidth: '215px' }}>
      <div
        style={{
          fontSize: '12.5px',
          fontWeight: 700,
          color: strongColor,
          marginBottom: '6px',
          paddingBottom: '5px',
          borderBottom: `1px solid ${isDark ? '#352654' : '#E5E7EB'}`,
        }}
      >
        {entry.sede}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {rows.map((r) => (
          <div
            key={r.label}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', fontSize: '12px' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: dimColor }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: r.color }} />
              {r.label}
            </span>
            <strong style={{ color: strongColor, fontVariantNumeric: 'tabular-nums' }}>
              {Number(r.value || 0).toLocaleString('es-CO')}
            </strong>
          </div>
        ))}
      </div>
      <div
        style={{
          marginTop: '6px',
          paddingTop: '5px',
          borderTop: `1px dashed ${isDark ? '#352654' : '#E5E7EB'}`,
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '12px',
          fontWeight: 700,
          color: strongColor,
        }}
      >
        <span>Total en sede</span>
        <span>{Number(entry.total || 0).toLocaleString('es-CO')}</span>
      </div>
    </div>
  );
}

function CustomStockTooltip({ active, payload, isDark, minBarColor }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const dimColor = isDark ? '#CBD5E1' : '#6D6E71';
  const strongColor = isDark ? '#F8FAFC' : '#013A53';
  const isYellowBadge = entry.moduloColor === '#F9B217';

  return (
    <div style={{ ...getTooltipBoxStyle(isDark), minWidth: '225px' }}>
      <div style={{ fontSize: '12.5px', fontWeight: 700, color: strongColor, marginBottom: '5px' }}>
        {entry.name}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '7px', flexWrap: 'wrap' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '2px 8px',
            borderRadius: '9999px',
            fontSize: '10.5px',
            fontWeight: 700,
            backgroundColor: entry.moduloColor || '#7B2CBF',
            color: isYellowBadge ? '#013A53' : '#FFFFFF',
          }}
        >
          {entry.modulo}
        </span>
        <span style={{ fontSize: '11px', color: dimColor }}>· {entry.sede}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: dimColor }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: '#EF4625' }} />
            Stock actual
          </span>
          <strong style={{ color: '#EF4625', fontVariantNumeric: 'tabular-nums' }}>
            {Number(entry.actual || 0).toLocaleString('es-CO')}
            {entry.actual === 0 ? ' (Agotado)' : ''}
          </strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: dimColor }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: minBarColor }} />
            Mínimo requerido
          </span>
          <strong style={{ color: strongColor, fontVariantNumeric: 'tabular-nums' }}>
            {Number(entry.minimo || 0).toLocaleString('es-CO')}
          </strong>
        </div>
        {entry.deficit > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '14px', paddingTop: '4px', borderTop: `1px dashed ${isDark ? '#352654' : '#E5E7EB'}` }}>
            <span style={{ color: dimColor }}>Déficit</span>
            <strong style={{ color: '#EF4625', fontVariantNumeric: 'tabular-nums' }}>
              -{Number(entry.deficit).toLocaleString('es-CO')} uds.
            </strong>
          </div>
        )}
      </div>
    </div>
  );
}

export default function InventoryDistributionCard({
  counts = {},
  datasets = null,
  sedes = [],
  loading = false,
  onNavigate,
}) {
  const [activeTab, setActiveTab] = useState('modulos'); // 'modulos' | 'programas' | 'sedes' | 'stock'
  const [metricMode, setMetricMode] = useState('referencias'); // 'referencias' | 'unidades'
  const [sedesScope, setSedesScope] = useState('todos'); // 'todos' | 'equipos'
  const [stockSection, setStockSection] = useState('todas'); // 'todas' | 'robotica' | 'papeleria' | 'electronica'
  const [hoveredKey, setHoveredKey] = useState(null);

  const isDark = useIsDarkTheme();
  const axisTickColor = isDark ? '#CBD5E1' : '#6D6E71';
  const gridStroke = isDark ? '#352654' : '#E5E7EB';
  const labelColor = isDark ? '#F8FAFC' : '#013A53';
  const minBarColor = isDark ? '#94A3B8' : '#103B56';

  const tabMeta = TAB_CONFIG[activeTab] || TAB_CONFIG.modulos;

  // 1. Datos de Módulos (Pestaña 1 - Dona)
  const modulesData = useMemo(() => {
    const isUnits = metricMode === 'unidades';
    return [
      {
        key: 'tecnologicos',
        tab: 'equipos',
        name: 'Equipos Tecnológicos',
        color: MODULE_COLORS.tecnologicos,
        value: isUnits ? Number(counts.equipos ?? 0) : Number(counts.equipos ?? 0),
      },
      {
        key: 'electronica',
        tab: 'electronica',
        name: 'Equipos de Electrónica',
        color: MODULE_COLORS.electronica,
        value: isUnits ? Number(counts.electronicaUnits ?? 0) : Number(counts.electronicaRows ?? 0),
      },
      {
        key: 'consumibles',
        tab: 'consumibles',
        name: 'Consumibles de Robótica',
        color: MODULE_COLORS.consumibles,
        value: isUnits ? Number(counts.consumiblesUnits ?? 0) : Number(counts.consumibles ?? 0),
      },
      {
        key: 'papeleria',
        tab: 'papeleria',
        name: 'Papelería e Insumos',
        color: MODULE_COLORS.papeleria,
        value: isUnits ? Number(counts.papeleriaUnits ?? 0) : Number(counts.papeleriaRows ?? 0),
      },
      {
        key: 'mobiliario',
        tab: 'mobiliario',
        name: 'Mobiliario y Enseres',
        color: MODULE_COLORS.mobiliario,
        value: isUnits ? Number(counts.mobiliarioUnits ?? 0) : Number(counts.mobiliarioRows ?? 0),
      },
    ];
  }, [counts, metricMode]);

  const totalModulesValue = useMemo(
    () => modulesData.reduce((acc, m) => acc + (Number.isFinite(m.value) ? m.value : 0), 0),
    [modulesData]
  );

  const donutChartData = useMemo(() => {
    const nonZero = modulesData.filter((m) => m.value > 0);
    if (nonZero.length > 0) return nonZero;
    return [{ key: 'empty', name: 'Sin registros', color: 'var(--line, #E5E7EB)', value: 1, isPlaceholder: true }];
  }, [modulesData]);

  // 2. Datos de Programas FMO (Pestaña 2 - Barras Verticales)
  const programsData = useMemo(() => {
    const emptyBreakdown = () => ({
      activos: 0,
      equipos_electronica: 0,
      consumibles: 0,
      papeleria: 0,
      mobiliario: 0,
    });
    const buckets = new Map(
      PROGRAM_SPECS.map((spec) => [spec.key, { ...spec, value: 0, breakdown: emptyBreakdown() }])
    );
    if (!datasets) {
      return PROGRAM_SPECS.filter((s) => s.key !== 'GENERAL').map((s) => ({
        ...s,
        value: 0,
        breakdown: emptyBreakdown(),
      }));
    }

    const isUnits = metricMode === 'unidades';
    const accumulateList = (arr, modulo, qtyGetter) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((item) => {
        if (!item) return;
        const pKey = resolveProgramaFMO(item, modulo);
        const bucket = buckets.get(pKey) || buckets.get('GENERAL');
        const qty = isUnits ? qtyGetter(item) : 1;
        bucket.value += qty;
        bucket.breakdown[modulo] += qty;
      });
    };

    accumulateList(datasets.activos, 'activos', () => 1);
    accumulateList(datasets.electronica, 'equipos_electronica', (r) => parseSafeQty(r?.cantidad, 1));
    accumulateList(datasets.consumibles, 'consumibles', (r) => parseSafeQty(r?.disponible ?? r?.quantity, 0));
    accumulateList(datasets.papeleria, 'papeleria', (r) => parseSafeQty(r?.disponible ?? r?.quantity, 0));
    accumulateList(datasets.mobiliario, 'mobiliario', (r) => parseSafeQty(r?.cantidad, 1));

    const result = Array.from(buckets.values());
    return result.filter((entry) => entry.key !== 'GENERAL' || entry.value > 0);
  }, [datasets, metricMode]);

  const totalProgramsValue = useMemo(
    () => programsData.reduce((acc, p) => acc + (Number.isFinite(p.value) ? p.value : 0), 0),
    [programsData]
  );

  // 3. Datos por Sedes (Pestaña 3 - Barras Horizontales Apiladas)
  const { sedesChartData, hasMantenimientoSedes } = useMemo(() => {
    if (!datasets) return { sedesChartData: [], hasMantenimientoSedes: false };

    const map = new Map();
    const ensureSede = (sedeLabel) => {
      if (!map.has(sedeLabel)) {
        map.set(sedeLabel, {
          sede: sedeLabel,
          label: truncateAxisLabel(sedeLabel, 18),
          disponible: 0,
          enCampo: 0,
          mantenimiento: 0,
          total: 0,
        });
      }
      return map.get(sedeLabel);
    };

    const addItemToSede = (item, qty, defaultStatus = 'disponible') => {
      const normalizedSede = resolveNormalizedSede(item, sedes, 'Medellín') || 'Medellín';
      const entry = ensureSede(normalizedSede);
      const status = item?.estado || item?.status ? classifySedeStatus(item) : defaultStatus;
      entry[status] += qty;
      entry.total += qty;
    };

    if (Array.isArray(datasets.activos)) {
      datasets.activos.forEach((a) => addItemToSede(a, 1));
    }
    if (Array.isArray(datasets.electronica)) {
      datasets.electronica.forEach((e) => addItemToSede(e, parseSafeQty(e?.cantidad, 1)));
    }

    if (sedesScope === 'todos') {
      if (Array.isArray(datasets.consumibles)) {
        datasets.consumibles.forEach((c) =>
          addItemToSede(c, parseSafeQty(c?.disponible ?? c?.quantity, 0), 'disponible')
        );
      }
      if (Array.isArray(datasets.papeleria)) {
        datasets.papeleria.forEach((p) =>
          addItemToSede(p, parseSafeQty(p?.disponible ?? p?.quantity, 0), 'disponible')
        );
      }
      if (Array.isArray(datasets.mobiliario)) {
        datasets.mobiliario.forEach((m) => addItemToSede(m, parseSafeQty(m?.cantidad, 1)));
      }
    }

    const sorted = Array.from(map.values())
      .filter((s) => s.total > 0)
      .sort((a, b) => b.total - a.total);

    let finalList = sorted;
    if (sorted.length > 8) {
      const top8 = sorted.slice(0, 8);
      const others = sorted.slice(8).reduce(
        (acc, cur) => ({
          sede: 'Otras sedes',
          label: 'Otras sedes',
          disponible: acc.disponible + cur.disponible,
          enCampo: acc.enCampo + cur.enCampo,
          mantenimiento: acc.mantenimiento + cur.mantenimiento,
          total: acc.total + cur.total,
        }),
        { sede: 'Otras sedes', label: 'Otras sedes', disponible: 0, enCampo: 0, mantenimiento: 0, total: 0 }
      );
      finalList = others.total > 0 ? [...top8, others] : top8;
    }

    const hasMaint = finalList.some((s) => s.mantenimiento > 0);
    return { sedesChartData: finalList, hasMantenimientoSedes: hasMaint };
  }, [datasets, sedes, sedesScope]);

  // 4. Datos de Stock Crítico (Pestaña 4 - Sub-filtro por sección + Top 8)
  const { criticalTop8, activeCriticalCount, stockSectionCounts } = useMemo(() => {
    const emptyCounts = { todas: 0, robotica: 0, papeleria: 0, electronica: 0 };
    if (!datasets) {
      return { criticalTop8: [], activeCriticalCount: 0, stockSectionCounts: emptyCounts };
    }

    const sortByUrgency = (list) =>
      [...list].sort((a, b) => {
        if (b.deficit !== a.deficit) return b.deficit - a.deficit;
        if (a.actual === 0 && b.actual !== 0) return -1;
        if (a.actual !== 0 && b.actual === 0) return 1;
        return a.actual - b.actual;
      });

    const collectAlerts = (arr, moduloLabel, moduloColor, defaultActual, defaultMin) => {
      if (!Array.isArray(arr)) return [];
      const rows = [];
      arr.forEach((item, idx) => {
        if (!item) return;
        const actual = parseSafeQty(item.disponible ?? item.cantidad ?? item.quantity, defaultActual);
        const minimo = parseSafeQty(item.minimo ?? item.stock_minimo ?? item.minStock, defaultMin);
        if (actual <= minimo) {
          const rawName = String(item.material || item.name || item.nombre || `Insumo ${idx + 1}`).trim();
          const sedeNorm = resolveNormalizedSede(item, sedes, 'Medellín') || 'Medellín';
          rows.push({
            id: `${moduloLabel}-${item.id ?? idx}`,
            name: rawName,
            shortName: truncateAxisLabel(rawName, 20),
            modulo: moduloLabel,
            moduloColor,
            sede: sedeNorm,
            actual,
            minimo,
            deficit: Math.max(0, minimo - actual),
          });
        }
      });
      return sortByUrgency(rows);
    };

    // Excluir explícitamente Equipos Tecnológicos (activos) y Mobiliario
    const roboticaAlerts = collectAlerts(datasets.consumibles, 'Robótica', '#7B2CBF', 0, 3);
    const papeleriaAlerts = collectAlerts(datasets.papeleria, 'Papelería', '#F9B217', 0, 3);
    const electronicaAlerts = collectAlerts(datasets.electronica, 'Electrónica', '#103B56', 1, 2);

    const todasAlerts = sortByUrgency([
      ...roboticaAlerts,
      ...papeleriaAlerts,
      ...electronicaAlerts,
    ]);

    const bySection = {
      todas: todasAlerts,
      robotica: roboticaAlerts,
      papeleria: papeleriaAlerts,
      electronica: electronicaAlerts,
    };

    const activeList = bySection[stockSection] || todasAlerts;
    return {
      criticalTop8: activeList.slice(0, 8),
      activeCriticalCount: activeList.length,
      stockSectionCounts: {
        todas: todasAlerts.length,
        robotica: roboticaAlerts.length,
        papeleria: papeleriaAlerts.length,
        electronica: electronicaAlerts.length,
      },
    };
  }, [datasets, sedes, stockSection]);

  const activeStockSectionMeta =
    STOCK_SECTIONS.find((s) => s.id === stockSection) || STOCK_SECTIONS[0];
  const dynamicSubtitle =
    activeTab === 'stock' ? activeStockSectionMeta.subtitle : tabMeta.subtitle;

  const showMetricToggle = activeTab === 'modulos' || activeTab === 'programas';

  return (
    <section style={{ marginTop: '24px' }}>
      <div className="analytics-panel-card">
        {/* Encabezado dinámico */}
        <div className="analytics-header-row">
          <div>
            <h2 className="analytics-title">{tabMeta.title}</h2>
            <p className="analytics-subtitle">{dynamicSubtitle}</p>
          </div>
        </div>

        {/* Fila de navegación por 4 pestañas + sub-filtro contextual */}
        <div className="analytics-controls-row">
          <div className="analytics-tabs-scroll" role="tablist" aria-label="Vistas analíticas del inventario">
            {Object.values(TAB_CONFIG).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`analytics-tab-btn${isActive ? ' active' : ''}`}
                >
                  <Icon size={14} strokeWidth={2.2} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {showMetricToggle && (
            <div className="analytics-subtoggle" role="group" aria-label="Métrica de conteo">
              {[
                { id: 'referencias', label: 'Por referencias' },
                { id: 'unidades', label: 'Por unidades' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={metricMode === opt.id}
                  onClick={() => setMetricMode(opt.id)}
                  className={`analytics-subtoggle-btn${metricMode === opt.id ? ' active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {activeTab === 'sedes' && (
            <div className="analytics-subtoggle" role="group" aria-label="Alcance por sede">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'equipos', label: 'Equipos' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={sedesScope === opt.id}
                  onClick={() => setSedesScope(opt.id)}
                  className={`analytics-subtoggle-btn${sedesScope === opt.id ? ' active' : ''}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {activeTab === 'stock' && (
            <span className={`analytics-alert-pill${activeCriticalCount === 0 ? ' ok' : ''}`}>
              {activeCriticalCount === 0 ? (
                <>
                  <CheckCircle2 size={14} strokeWidth={2.3} />
                  <span>0 ítems bajo mínimo</span>
                </>
              ) : (
                <>
                  <AlertTriangle size={14} strokeWidth={2.3} />
                  <span>
                    {activeCriticalCount} {activeCriticalCount === 1 ? 'ítem bajo mínimo' : 'ítems bajo mínimo'}
                  </span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Área de visualización con altura estable */}
        <div className="analytics-chart-stage">
          {loading ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '24px',
                alignItems: 'center',
                minHeight: '320px',
              }}
            >
              <div className="kpi-skeleton-box animate-pulse" style={{ height: '260px', borderRadius: '16px' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <div key={n} className="kpi-skeleton-box animate-pulse" style={{ height: '42px', borderRadius: '12px' }} />
                ))}
              </div>
            </div>
          ) : activeTab === 'modulos' ? (
            /* PESTAÑA 1: MÓDULOS (DONA + DESGLOSE LATERAL INTERACTIVO) */
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: '24px',
                alignItems: 'center',
              }}
            >
              <div style={{ position: 'relative', width: '100%', height: '285px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="62%"
                      outerRadius="88%"
                      paddingAngle={donutChartData.length > 1 ? 3 : 0}
                      cornerRadius={6}
                      stroke="none"
                      onMouseEnter={(_, idx) => {
                        const item = donutChartData[idx];
                        if (item && !item.isPlaceholder) setHoveredKey(item.key);
                      }}
                      onMouseLeave={() => setHoveredKey(null)}
                    >
                      {donutChartData.map((entry) => {
                        const isDimmed = hoveredKey && hoveredKey !== entry.key;
                        return (
                          <Cell
                            key={entry.key}
                            fill={entry.color}
                            fillOpacity={isDimmed ? 0.35 : 1}
                            style={{ transition: 'fill-opacity 0.2s ease', cursor: onNavigate ? 'pointer' : 'default' }}
                            onClick={() => {
                              if (onNavigate && !entry.isPlaceholder) {
                                onNavigate('inventario', entry.tab ? { tab: entry.tab } : undefined);
                              }
                            }}
                          />
                        );
                      })}
                    </Pie>
                    {totalModulesValue > 0 && (
                      <Tooltip content={<CustomDonutTooltip total={totalModulesValue} isDark={isDark} />} />
                    )}
                  </PieChart>
                </ResponsiveContainer>

                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    textAlign: 'center',
                    padding: '0 24px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '1.85rem',
                      fontWeight: 800,
                      lineHeight: 1.1,
                      color: labelColor,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {totalModulesValue.toLocaleString('es-CO')}
                  </span>
                  <span
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 600,
                      color: axisTickColor,
                      marginTop: '4px',
                    }}
                  >
                    {metricMode === 'unidades' ? 'Total unidades' : 'Total referencias'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {modulesData.map((mod) => {
                  const pctNum = totalModulesValue > 0 ? (mod.value / totalModulesValue) * 100 : 0;
                  const pctLabel = totalModulesValue > 0 ? pctNum.toFixed(1) : '0';
                  const isHovered = hoveredKey === mod.key;

                  return (
                    <div
                      key={mod.key}
                      onMouseEnter={() => setHoveredKey(mod.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => onNavigate && onNavigate('inventario', { tab: mod.tab })}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '12px',
                        border: isHovered
                          ? `1px solid ${mod.color}`
                          : `1px solid ${gridStroke}`,
                        backgroundColor: isHovered
                          ? isDark
                            ? 'rgba(157, 78, 221, 0.14)'
                            : 'rgba(123, 44, 191, 0.05)'
                          : isDark
                            ? 'rgba(20, 13, 34, 0.45)'
                            : 'transparent',
                        cursor: onNavigate ? 'pointer' : 'default',
                        transition: 'all 0.18s ease',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          marginBottom: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          <span
                            style={{
                              width: '10px',
                              height: '10px',
                              borderRadius: '9999px',
                              backgroundColor: mod.color,
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              color: labelColor,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {mod.name}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 700,
                            color: labelColor,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }}
                        >
                          {mod.value.toLocaleString('es-CO')}{' '}
                          <span style={{ fontWeight: 600, color: axisTickColor }}>({pctLabel}%)</span>
                        </div>
                      </div>

                      <div
                        style={{
                          width: '100%',
                          height: '5px',
                          borderRadius: '9999px',
                          backgroundColor: gridStroke,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, pctNum))}%`,
                            height: '100%',
                            borderRadius: '9999px',
                            backgroundColor: mod.color,
                            transition: 'width 0.35s ease',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'programas' ? (
            /* PESTAÑA 2: PROGRAMAS FMO (COLUMNAS VERTICALES) */
            (() => {
              const zeroPrograms = programsData.filter((p) => p.value === 0);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', height: '320px' }}>
                  <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={programsData} margin={{ top: 26, right: 16, left: 0, bottom: 6 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} strokeOpacity={0.7} vertical={false} />
                        <XAxis
                          dataKey="shortName"
                          tick={{ fill: axisTickColor, fontSize: 12, fontWeight: 600 }}
                          axisLine={{ stroke: gridStroke }}
                          tickLine={false}
                          interval={0}
                        />
                        <YAxis
                          tick={{ fill: axisTickColor, fontSize: 11.5, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                          tickFormatter={(v) => Number(v).toLocaleString('es-CO')}
                        />
                        <Tooltip
                          cursor={{ fill: isDark ? 'rgba(157, 78, 221, 0.12)' : 'rgba(123, 44, 191, 0.06)' }}
                          content={
                            <CustomProgramTooltip
                              total={totalProgramsValue}
                              metricMode={metricMode}
                              isDark={isDark}
                            />
                          }
                        />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={52}>
                          {programsData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                          <LabelList
                            dataKey="value"
                            content={({ x = 0, y = 0, width = 0, value = 0 }) => {
                              const xNum = Number.isFinite(Number(x)) ? Number(x) : 0;
                              const yNum = Number.isFinite(Number(y)) ? Number(y) : 0;
                              const wNum = Number.isFinite(Number(width)) ? Number(width) : 0;
                              const valNum = Number(value || 0);
                              const isZero = valNum === 0;
                              return (
                                <text
                                  x={xNum + wNum / 2}
                                  y={Math.max(12, yNum - 8)}
                                  textAnchor="middle"
                                  fill={isZero ? (isDark ? '#64748B' : '#9CA3AF') : labelColor}
                                  fontSize={isZero ? 11 : 12}
                                  fontWeight={isZero ? 600 : 700}
                                  fontFamily="Poppins, sans-serif"
                                >
                                  {valNum.toLocaleString('es-CO')}
                                </text>
                              );
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {zeroPrograms.length > 0 && (
                    <div
                      style={{
                        textAlign: 'center',
                        fontSize: '11.5px',
                        color: axisTickColor,
                        paddingTop: '4px',
                        fontWeight: 500,
                      }}
                    >
                      {zeroPrograms.length}{' '}
                      {zeroPrograms.length === 1
                        ? 'programa sin recursos asignados aún:'
                        : 'programas sin recursos asignados aún:'}{' '}
                      <strong style={{ color: labelColor, fontWeight: 600 }}>
                        {zeroPrograms.map((p) => p.shortName).join(', ')}
                      </strong>
                    </div>
                  )}
                </div>
              );
            })()
          ) : activeTab === 'sedes' ? (
            /* PESTAÑA 3: SEDES (BARRAS HORIZONTALES APILADAS) */
            <div style={{ display: 'flex', flexDirection: 'column', height: '320px' }}>
              <div className="analytics-legend">
                <span className="analytics-legend-item">
                  <span className="analytics-legend-swatch" style={{ backgroundColor: '#7B2CBF' }} />
                  <span>Disponible / En bodega</span>
                </span>
                <span className="analytics-legend-item">
                  <span className="analytics-legend-swatch" style={{ backgroundColor: '#00ABCC' }} />
                  <span>En campo / Prestado</span>
                </span>
                {hasMantenimientoSedes && (
                  <span className="analytics-legend-item">
                    <span className="analytics-legend-swatch" style={{ backgroundColor: '#F9B217' }} />
                    <span>Mantenimiento / Otros</span>
                  </span>
                )}
              </div>

              {sedesChartData.length === 0 ? (
                <div className="analytics-empty-positive" style={{ minHeight: '260px' }}>
                  <MapPin size={38} color="#7B2CBF" />
                  <p style={{ margin: 0, color: axisTickColor, fontSize: '13px', fontWeight: 600 }}>
                    No hay existencias registradas por sede para el filtro actual.
                  </p>
                </div>
              ) : (
                <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sedesChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} strokeOpacity={0.7} horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: axisTickColor, fontSize: 11.5, fontWeight: 600 }}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                        allowDecimals={false}
                        tickFormatter={(v) => Number(v).toLocaleString('es-CO')}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={130}
                        tick={{ fill: labelColor, fontSize: 12, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(157, 78, 221, 0.12)' : 'rgba(123, 44, 191, 0.05)' }}
                        content={<CustomSedeTooltip isDark={isDark} />}
                      />
                      <Bar dataKey="disponible" stackId="sede" fill="#7B2CBF" barSize={20} radius={[4, 0, 0, 4]} />
                      <Bar
                        dataKey="enCampo"
                        stackId="sede"
                        fill="#00ABCC"
                        barSize={20}
                        radius={hasMantenimientoSedes ? [0, 0, 0, 0] : [0, 4, 4, 0]}
                      />
                      {hasMantenimientoSedes && (
                        <Bar dataKey="mantenimiento" stackId="sede" fill="#F9B217" barSize={20} radius={[0, 4, 4, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          ) : (
            /* PESTAÑA 4: STOCK CRÍTICO CON SUB-FILTRO POR SECCIÓN */
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: '320px' }}>
              <div className="analytics-stock-topbar">
                <div className="analytics-stock-chips" role="group" aria-label="Filtrar alertas por sección de inventario">
                  {STOCK_SECTIONS.map((sec) => {
                    const isActive = stockSection === sec.id;
                    const secCount = stockSectionCounts[sec.id] ?? 0;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setStockSection(sec.id)}
                        className={`analytics-stock-chip${isActive ? ' active' : ''}`}
                        style={{
                          '--chip-accent': sec.accent,
                          '--chip-active-text': sec.activeText,
                        }}
                      >
                        {sec.id !== 'todas' && <span className="analytics-stock-chip-dot" aria-hidden="true" />}
                        <span>
                          {sec.label} ({secCount})
                        </span>
                      </button>
                    );
                  })}
                </div>

                {criticalTop8.length > 0 && (
                  <div className="analytics-legend" style={{ marginBottom: 0 }}>
                    <span className="analytics-legend-item">
                      <span className="analytics-legend-swatch" style={{ backgroundColor: '#EF4625' }} />
                      <span>Stock actual</span>
                    </span>
                    <span className="analytics-legend-item">
                      <span className="analytics-legend-swatch" style={{ backgroundColor: minBarColor }} />
                      <span>Mínimo requerido</span>
                    </span>
                  </div>
                )}
              </div>

              {criticalTop8.length === 0 ? (
                <div className="analytics-empty-positive" style={{ minHeight: '268px' }}>
                  <CheckCircle2 size={46} color="#ABD037" strokeWidth={2.2} />
                  <div style={{ fontSize: '14.5px', fontWeight: 700, color: labelColor }}>
                    {stockSection === 'todas'
                      ? 'Todo el inventario de consumibles se encuentra por encima del stock mínimo'
                      : `Sin alertas de stock crítico en ${activeStockSectionMeta.emptyTarget}`}
                  </div>
                  <p style={{ margin: 0, fontSize: '12.5px', color: axisTickColor, maxWidth: '460px' }}>
                    {stockSection === 'todas'
                      ? 'No existen insumos de robótica, papelería ni electrónica en nivel de alerta en este momento.'
                      : 'Todas las referencias de esta sección superan el umbral mínimo establecido.'}
                  </p>
                </div>
              ) : (
                <div style={{ height: '274px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={criticalTop8}
                      layout="vertical"
                      margin={{ top: 4, right: 112, left: 4, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} strokeOpacity={0.7} horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: axisTickColor, fontSize: 11.5, fontWeight: 600 }}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                        allowDecimals={false}
                        tickFormatter={(v) => Number(v).toLocaleString('es-CO')}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={142}
                        tick={{ fill: labelColor, fontSize: 11.5, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(157, 78, 221, 0.12)' : 'rgba(123, 44, 191, 0.05)' }}
                        content={<CustomStockTooltip isDark={isDark} minBarColor={minBarColor} />}
                      />
                      <Bar dataKey="actual" name="Stock actual" fill="#EF4625" barSize={9} radius={[0, 5, 5, 0]} />
                      <Bar dataKey="minimo" name="Mínimo requerido" fill={minBarColor} barSize={9} radius={[0, 5, 5, 0]}>
                        <LabelList
                          dataKey="minimo"
                          content={({ x = 0, y = 0, width = 0, height = 0, index }) => {
                            const row = criticalTop8[index];
                            if (!row) return null;
                            const isDepleted = row.actual === 0;
                            const text = isDepleted
                              ? `0 / ${row.minimo} · Agotado`
                              : `${row.actual} / ${row.minimo}`;
                            const xNum = Number.isFinite(Number(x)) ? Number(x) : 0;
                            const yNum = Number.isFinite(Number(y)) ? Number(y) : 0;
                            const wNum = Number.isFinite(Number(width)) ? Number(width) : 0;
                            const hNum = Number.isFinite(Number(height)) ? Number(height) : 0;
                            return (
                              <text
                                x={xNum + wNum + 8}
                                y={yNum + hNum / 2 + 4}
                                fill={isDepleted ? '#EF4625' : labelColor}
                                fontSize={11}
                                fontWeight={700}
                                fontFamily="Poppins, sans-serif"
                              >
                                {text}
                              </text>
                            );
                          }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
