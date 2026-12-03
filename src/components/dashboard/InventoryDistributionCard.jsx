import React, { useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

const MODULE_COLORS = {
  tecnologicos: '#00ABCC',
  electronica: '#103B56',
  consumibles: '#7B2CBF',
  papeleria: '#F9B217',
  mobiliario: '#ABD037',
};

function CustomDonutTooltip({ active, payload, total }) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0.0';

  return (
    <div
      style={{
        backgroundColor: 'var(--surface, #FFFFFF)',
        border: '1px solid var(--line, #E5E7EB)',
        borderRadius: '12px',
        padding: '10px 14px',
        boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.18)',
        color: 'var(--text-h, #013A53)',
        fontFamily: "'Poppins', sans-serif",
        minWidth: '170px',
      }}
    >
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
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim, #6D6E71)', fontWeight: 600 }}>
        {Number(entry.value || 0).toLocaleString('es-CO')}{' '}
        <span style={{ color: 'var(--text-h, #013A53)', fontWeight: 700 }}>({pct}%)</span>
      </div>
    </div>
  );
}

export default function InventoryDistributionCard({
  counts = {},
  loading = false,
  onNavigate,
}) {
  const [metricMode, setMetricMode] = useState('referencias'); // 'referencias' | 'unidades'
  const [hoveredKey, setHoveredKey] = useState(null);

  const modulesData = useMemo(() => {
    const isUnits = metricMode === 'unidades';
    return [
      {
        key: 'tecnologicos',
        name: 'Equipos Tecnológicos',
        color: MODULE_COLORS.tecnologicos,
        value: isUnits ? Number(counts.equipos ?? 0) : Number(counts.equipos ?? 0),
      },
      {
        key: 'electronica',
        name: 'Equipos de Electrónica',
        color: MODULE_COLORS.electronica,
        value: isUnits ? Number(counts.electronicaUnits ?? 0) : Number(counts.electronicaRows ?? 0),
      },
      {
        key: 'consumibles',
        name: 'Consumibles de Robótica',
        color: MODULE_COLORS.consumibles,
        value: isUnits ? Number(counts.consumiblesUnits ?? 0) : Number(counts.consumibles ?? 0),
      },
      {
        key: 'papeleria',
        name: 'Papelería e Insumos',
        color: MODULE_COLORS.papeleria,
        value: isUnits ? Number(counts.papeleriaUnits ?? 0) : Number(counts.papeleriaRows ?? 0),
      },
      {
        key: 'mobiliario',
        name: 'Mobiliario y Enseres',
        color: MODULE_COLORS.mobiliario,
        value: isUnits ? Number(counts.mobiliarioUnits ?? 0) : Number(counts.mobiliarioRows ?? 0),
      },
    ];
  }, [counts, metricMode]);

  const totalValue = useMemo(
    () => modulesData.reduce((acc, m) => acc + (Number.isFinite(m.value) ? m.value : 0), 0),
    [modulesData]
  );

  // Recharts necesita al menos un segmento > 0 para dibujar el anillo cuando todo es 0
  const chartData = useMemo(() => {
    const nonZero = modulesData.filter((m) => m.value > 0);
    if (nonZero.length > 0) return nonZero;
    return [{ key: 'empty', name: 'Sin registros', color: 'var(--line, #E5E7EB)', value: 1, isPlaceholder: true }];
  }, [modulesData]);

  return (
    <section style={{ marginTop: '24px' }}>
      <div
        className="panel"
        style={{
          backgroundColor: 'var(--surface, #FFFFFF)',
          border: '1px solid var(--line, #E5E7EB)',
          borderRadius: '18px',
          padding: '22px 24px',
          fontFamily: "'Poppins', sans-serif",
        }}
      >
        {/* Encabezado: Título + Toggle Por referencias / Por unidades */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontSize: '1.08rem',
                fontWeight: 800,
                color: 'var(--text-h, #013A53)',
              }}
            >
              Distribución del Inventario por Módulo
            </h2>
            <p
              style={{
                margin: '3px 0 0 0',
                fontSize: '12.5px',
                color: 'var(--text-dim, #6D6E71)',
              }}
            >
              Participación actual en el catálogo institucional
            </p>
          </div>

          {/* Selector tipo píldora */}
          <div
            role="tablist"
            aria-label="Métrica de distribución"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '4px',
              borderRadius: '9999px',
              backgroundColor: 'var(--bg, #F4F4F2)',
              border: '1px solid var(--line, #E5E7EB)',
              gap: '4px',
            }}
          >
            {[
              { id: 'referencias', label: 'Por referencias' },
              { id: 'unidades', label: 'Por unidades' },
            ].map((tab) => {
              const active = metricMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMetricMode(tab.id)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    fontSize: '12px',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'all 0.18s ease',
                    backgroundColor: active ? '#7B2CBF' : 'transparent',
                    color: active ? '#FFFFFF' : 'var(--text-dim, #6D6E71)',
                    boxShadow: active ? '0 2px 8px rgba(123, 44, 191, 0.28)' : 'none',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenido en 2 columnas: Dona (izquierda) + Desglose interactivo (derecha) */}
        {loading ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '24px',
              alignItems: 'center',
            }}
          >
            <div className="kpi-skeleton-box animate-pulse" style={{ height: '250px', borderRadius: '16px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="kpi-skeleton-box animate-pulse" style={{ height: '42px', borderRadius: '12px' }} />
              ))}
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '24px',
              alignItems: 'center',
            }}
          >
            {/* Gráfica de Dona */}
            <div style={{ position: 'relative', width: '100%', height: '270px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="62%"
                    outerRadius="88%"
                    paddingAngle={chartData.length > 1 ? 3 : 0}
                    cornerRadius={6}
                    stroke="none"
                    onMouseEnter={(_, idx) => {
                      const item = chartData[idx];
                      if (item && !item.isPlaceholder) setHoveredKey(item.key);
                    }}
                    onMouseLeave={() => setHoveredKey(null)}
                  >
                    {chartData.map((entry) => {
                      const isDimmed = hoveredKey && hoveredKey !== entry.key;
                      return (
                        <Cell
                          key={entry.key}
                          fill={entry.color}
                          fillOpacity={isDimmed ? 0.35 : 1}
                          style={{ transition: 'fill-opacity 0.2s ease', cursor: onNavigate ? 'pointer' : 'default' }}
                          onClick={() => {
                            if (onNavigate && !entry.isPlaceholder) onNavigate('inventario');
                          }}
                        />
                      );
                    })}
                  </Pie>
                  {totalValue > 0 && <Tooltip content={<CustomDonutTooltip total={totalValue} />} />}
                </PieChart>
              </ResponsiveContainer>

              {/* Dato central dentro de la dona */}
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
                    color: 'var(--text-h, #013A53)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {totalValue.toLocaleString('es-CO')}
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 600,
                    color: 'var(--text-dim, #6D6E71)',
                    marginTop: '4px',
                  }}
                >
                  {metricMode === 'unidades' ? 'Total unidades' : 'Total referencias'}
                </span>
              </div>
            </div>

            {/* Leyenda / desglose lateral interactivo */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {modulesData.map((mod) => {
                const pctNum = totalValue > 0 ? (mod.value / totalValue) * 100 : 0;
                const pctLabel = totalValue > 0 ? pctNum.toFixed(1) : '0';
                const isHovered = hoveredKey === mod.key;

                return (
                  <div
                    key={mod.key}
                    onMouseEnter={() => setHoveredKey(mod.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onNavigate && onNavigate('inventario')}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '12px',
                      border: isHovered
                        ? `1px solid ${mod.color}`
                        : '1px solid var(--line, #E5E7EB)',
                      backgroundColor: isHovered
                        ? 'var(--surface-hover, rgba(123, 44, 191, 0.06))'
                        : 'var(--surface-2, transparent)',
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
                            color: 'var(--text-h, #013A53)',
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
                          color: 'var(--text-h, #013A53)',
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0,
                        }}
                      >
                        {mod.value.toLocaleString('es-CO')}{' '}
                        <span style={{ fontWeight: 600, color: 'var(--text-dim, #6D6E71)' }}>
                          ({pctLabel}%)
                        </span>
                      </div>
                    </div>

                    {/* Barra de progreso sutil */}
                    <div
                      style={{
                        width: '100%',
                        height: '5px',
                        borderRadius: '9999px',
                        backgroundColor: 'var(--line, #E5E7EB)',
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
        )}
      </div>
    </section>
  );
}
