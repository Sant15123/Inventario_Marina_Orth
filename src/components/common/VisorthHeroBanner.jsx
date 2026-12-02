import React from 'react';

/**
 * Hero Banner estilo Visorth con degradado morado institucional (#7B2CBF -> #5A189A),
 * eyebrow en #ABD037, ola decorativa inferior derecha en #ABD037 y fila de mini-KPIs glassmorphism.
 */
export default function VisorthHeroBanner({
  eyebrow = 'PANORAMA GENERAL · SIGA-FMO',
  title = '',
  subtitle = '',
  actionSlot = null,
  kpis = [],
}) {
  return (
    <section className="visorth-hero" aria-label={title}>
      {/* Ola decorativa inferior derecha en #ABD037 */}
      <svg
        className="visorth-hero-wave"
        viewBox="0 0 320 160"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M320 160H30C78 128 118 98 168 94C218 90 250 56 286 24C302 10 312 4 320 0V160Z"
          fill="#ABD037"
          fillOpacity="0.24"
        />
        <path
          d="M320 160H96C136 136 168 114 214 110C256 106 284 78 320 48V160Z"
          fill="#ABD037"
          fillOpacity="0.42"
        />
      </svg>

      <div className="visorth-hero-inner">
        <div className="visorth-hero-top">
          <div style={{ minWidth: 0, flex: '1 1 320px' }}>
            <div className="visorth-hero-eyebrow">{eyebrow}</div>
            <h1 className="visorth-hero-title">{title}</h1>
            {subtitle && <p className="visorth-hero-subtitle">{subtitle}</p>}
          </div>
          {actionSlot && <div style={{ flexShrink: 0 }}>{actionSlot}</div>}
        </div>

        {Array.isArray(kpis) && kpis.length > 0 && (
          <div className="visorth-hero-kpis">
            {kpis.map((kpi) => {
              const Tag = kpi.onClick ? 'button' : 'div';
              return (
                <Tag
                  key={kpi.key || kpi.label}
                  type={kpi.onClick ? 'button' : undefined}
                  onClick={kpi.onClick}
                  className="visorth-hero-kpi"
                  title={kpi.title || kpi.label}
                  style={{
                    border: '1px solid rgba(255, 255, 255, 0.22)',
                    cursor: kpi.onClick ? 'pointer' : 'default',
                    fontFamily: "'Poppins', sans-serif",
                  }}
                >
                  <div className="visorth-hero-kpi-label">{kpi.label}</div>
                  <div className="visorth-hero-kpi-value mono-num">
                    {kpi.loading ? '…' : kpi.value}
                  </div>
                  {kpi.sub && <div className="visorth-hero-kpi-sub">{kpi.sub}</div>}
                </Tag>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
