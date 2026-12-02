import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Box,
  HandCoins,
  History,
  Users,
  Laptop,
  ShoppingCart,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LogoBlanco } from '../ProgramBadge';

/**
 * Sidebar Component (Estética Visorth morada institucional #7B2CBF -> #5A189A)
 */
export default function Sidebar({
  currentView,
  onViewChange,
  mobileOpen = false,
  onCloseMobile,
}) {
  const { currentUser, isAdmin, isSupervisor, isUsuario, isCoordinador } = useAuth();

  const navItems = isUsuario
    ? [
        {
          id: 'mi-panel',
          label: 'Mis Asignaciones',
          icon: <Laptop className="w-4 h-4" />,
        },
        {
          id: 'historial',
          label: 'Historial Personal',
          icon: <History className="w-4 h-4" />,
        },
      ]
    : isCoordinador
    ? [
        {
          id: 'resumen',
          label: 'Resumen',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          id: 'compras',
          label: 'Gestión de Compras',
          icon: <ShoppingCart className="w-4 h-4" />,
        },
        {
          id: 'inventario',
          label: 'Inventario',
          icon: <Box className="w-4 h-4" />,
        },
        {
          id: 'historial',
          label: 'Historial',
          icon: <History className="w-4 h-4" />,
        },
      ]
    : [
        {
          id: 'resumen',
          label: 'Resumen',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          id: 'inventario',
          label: 'Inventario',
          icon: <Box className="w-4 h-4" />,
        },
        {
          id: 'prestamos',
          label: 'Préstamos y Entregas',
          icon: <HandCoins className="w-4 h-4" />,
        },
        ...(isAdmin
          ? [
              {
                id: 'compras',
                label: 'Gestión de Compras',
                icon: <ShoppingCart className="w-4 h-4" />,
              },
            ]
          : []),
        {
          id: 'historial',
          label: 'Historial',
          icon: <History className="w-4 h-4" />,
        },
        ...((isAdmin || isSupervisor)
          ? [
              {
                id: 'usuarios',
                label: 'Usuarios',
                icon: <Users className="w-4 h-4" />,
              },
            ]
          : []),
      ];

  const navRef = useRef(null);
  const itemRefs = useRef({});
  const hasMountedRef = useRef(false);
  const [pillStyle, setPillStyle] = useState({
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    ready: false,
  });
  const [enableTransition, setEnableTransition] = useState(false);

  const updatePillPosition = useCallback(() => {
    const activeEl = itemRefs.current[currentView];
    if (!activeEl) return;
    setPillStyle({
      top: activeEl.offsetTop,
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      ready: true,
    });
  }, [currentView]);

  useLayoutEffect(() => {
    updatePillPosition();

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        const rafId = requestAnimationFrame(() => setEnableTransition(true));
        return () => cancelAnimationFrame(rafId);
      }
    }
    return undefined;
  }, [updatePillPosition, currentUser?.rol]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return undefined;

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        updatePillPosition();
      });
      observer.observe(navEl);
    }
    window.addEventListener('resize', updatePillPosition);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updatePillPosition);
    };
  }, [updatePillPosition]);

  const roleInitial = String(currentUser?.rol || 'U').trim().charAt(0).toUpperCase();

  return (
    <aside className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`}>
      <div>
        <div className="sidebar-header px-5 py-6" style={{ position: 'relative' }}>
          <img
            src={LogoBlanco}
            alt="Fundación Marina Orth"
            style={{
              width: '100%',
              maxWidth: '170px',
              height: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
          {mobileOpen && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Cerrar menú lateral"
              style={{
                position: 'absolute',
                top: '14px',
                right: '8px',
                background: 'rgba(255,255,255,0.14)',
                border: 'none',
                borderRadius: '8px',
                color: '#FFFFFF',
                width: '30px',
                height: '30px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="sidebar-group-label">
          <span>{isUsuario ? 'MI ESPACIO' : 'GESTIÓN'}</span>
        </div>

        <nav
          ref={navRef}
          aria-label="Navegación principal"
          className="relative"
          style={{ marginTop: '6px', position: 'relative' }}
        >
          {pillStyle.ready && (
            <div
              aria-hidden="true"
              className="sidebar-sliding-pill pointer-events-none z-0"
              style={{
                position: 'absolute',
                top: `${pillStyle.top}px`,
                left: `${pillStyle.left}px`,
                width: `${pillStyle.width}px`,
                height: `${pillStyle.height}px`,
                borderRadius: '12px',
                backgroundColor: '#ABD037',
                boxShadow: '0 4px 14px rgba(171, 208, 55, 0.35)',
                transition: enableTransition
                  ? 'top 300ms cubic-bezier(0.22, 1, 0.36, 1), left 300ms cubic-bezier(0.22, 1, 0.36, 1), width 300ms cubic-bezier(0.22, 1, 0.36, 1), height 300ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
              }}
            />
          )}

          <ul className="nav-menu">
            {navItems.map((item) => {
              const isActive = currentView === item.id;
              return (
                <li key={item.id}>
                  <button
                    ref={(el) => {
                      itemRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => {
                      onViewChange(item.id);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`nav-item-btn group relative z-10 ${isActive ? 'active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="dot" aria-hidden="true" />
                    <span className="nav-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span style={{ fontWeight: isActive ? 700 : 600 }}>
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-role-card">
          <span className="sidebar-role-badge" aria-hidden="true">
            {roleInitial}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#FFFFFF',
                textTransform: 'capitalize',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {currentUser?.rol || 'Usuario'}
            </div>
            <div style={{ fontSize: '10.5px', color: 'rgba(255,255,255,0.74)' }}>
              SIGA-FMO · v2.0
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
