import React, { useState, useRef, useEffect } from 'react';
import UserAvatar from '../common/UserAvatar';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { User, ChevronDown, LogOut, KeyRound, ChevronRight, Phone, Sun, Moon, Download, Check, Menu, X } from 'lucide-react';
import ModalCambiarPassword from '../modals/ModalCambiarPassword';
import ActualizarTelefonoModal from '../modals/ActualizarTelefonoModal';
import NotificationBell from './NotificationBell';

/**
 * Header Component
 * Barra superior limpia estilo Visorth con título de vista, búsqueda rápida,
 * alternador de tema, campana realtime, píldora de usuario (#7B2CBF) y botón Excel.
 */
export default function Header({
  viewTitle = 'Resumen',
  onOpenMobileMenu,
  searchTerm,
  searchResetKey = 0,
  onSearchChange,
  placeholder = 'Buscar equipo, consumible, código o responsable...',
  onExportExcel,
  onSync,
  theme = 'dark',
  onToggleTheme,
  onNavigate,
}) {
  const isDark = theme === 'dark';
  const navigate = useNavigate();
  const { showInfo, showError } = useToast();
  const { currentUser, usuarios, logout, isUsuario, isSupervisor, isCoordinador } = useAuth();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [modalPasswordAbierto, setModalPasswordAbierto] = useState(false);
  const [modalTelefonoAbierto, setModalTelefonoAbierto] = useState(false);
  const [exportState, setExportState] = useState('idle'); // 'idle' | 'exporting' | 'success'
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const exportResetTimerRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const lastResetKeyRef = useRef(searchResetKey);
  const [inputValue, setInputValue] = useState(() => String(searchTerm ?? ''));
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (exportResetTimerRef.current) {
        clearTimeout(exportResetTimerRef.current);
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (searchResetKey !== lastResetKeyRef.current) {
      lastResetKeyRef.current = searchResetKey;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setInputValue('');
    }
  }, [searchResetKey]);

  const handleSearchInputChange = (e) => {
    const nextValue = e.target.value;
    setInputValue(nextValue);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (nextValue === '') {
      onSearchChange?.('');
      return;
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      onSearchChange?.(nextValue);
    }, 250);
  };

  const handleExcelClick = async () => {
    if (exportState !== 'idle' || typeof onExportExcel !== 'function') return;
    setExportState('exporting');
    const startedAt = Date.now();
    try {
      await onExportExcel();
      const elapsed = Date.now() - startedAt;
      if (elapsed < 400) {
        await new Promise((resolve) => setTimeout(resolve, 400 - elapsed));
      }
      if (!isMountedRef.current) return;
      setExportState('success');
      if (exportResetTimerRef.current) clearTimeout(exportResetTimerRef.current);
      exportResetTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) setExportState('idle');
      }, 2000);
    } catch (err) {
      if (!isMountedRef.current) return;
      setExportState('idle');
      if (typeof showError === 'function') {
        showError('Error al exportar Excel', err?.message || 'No se pudo generar el reporte Excel.');
      }
    }
  };

  // Resolver usuario coincidente en catálogo reactivo para foto de perfil y teléfono reales
  const matchedUsuario = usuarios?.find(
    (u) =>
      (currentUser?.id && String(u.id) === String(currentUser.id)) ||
      (currentUser?.documento && String(u.documento) === String(currentUser.documento)) ||
      (currentUser?.email && String(u.email).toLowerCase() === String(currentUser.email).toLowerCase())
  );

  const userAvatarUrl =
    currentUser?.avatar_url ||
    currentUser?.avatarUrl ||
    currentUser?.foto_perfil ||
    matchedUsuario?.avatar_url ||
    matchedUsuario?.avatarUrl ||
    matchedUsuario?.foto_perfil ||
    null;

  const userPhone = String(
    currentUser?.telefono ||
      currentUser?.celular ||
      currentUser?.phone ||
      matchedUsuario?.telefono ||
      matchedUsuario?.celular ||
      matchedUsuario?.phone ||
      ''
  ).trim();

  const handleLogout = () => {
    setUserDropdownOpen(false);
    logout();
    navigate('/login', { replace: true });
    showInfo('Sesión Cerrada', 'Has cerrado tu sesión institucional de manera segura.');
  };

  // Cerrar dropdown al hacer clic afuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setUserDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Estilos de badge de rol
  const getRolBadgeClass = (rol) => {
    switch (rol?.toLowerCase()) {
      case 'administrador':
        return 'bg-[#7b2cbf]/10 text-[#7b2cbf] border border-[#7b2cbf]/25 font-bold';
      case 'coordinador':
        return 'bg-[#2CACD0]/20 text-[#0284c7] border border-[#2CACD0]/40 font-bold dark:bg-[#2CACD0]/30 dark:text-[#38bdf8]';
      case 'supervisor':
        return 'bg-amber-100 text-amber-800 border border-amber-300 font-bold dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/60';
      case 'operador':
        return 'bg-[#abd037]/15 text-[#4d7c0f] border border-[#abd037]/40 font-bold dark:bg-[#abd037]/25 dark:text-[#abd037]';
      case 'usuario':
      default:
        return 'bg-[#2CACD0]/15 text-[#013a52] dark:text-[#2CACD0] border border-[#2CACD0]/30 font-bold';
    }
  };

  return (
    <header className="header-bar">
      <div className="header-left-cluster min-w-0 flex-1">
        {onOpenMobileMenu && (
          <button
            type="button"
            className="mobile-menu-btn shrink-0"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú de navegación"
          >
            <Menu size={18} />
          </button>
        )}
        <h2 className="header-view-title min-w-0 flex-1 truncate" title={viewTitle}>{viewTitle}</h2>
        <div className="header-search" translate="no">
          <span className="header-search-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </span>
          <input
            ref={searchInputRef}
            type="text"
            placeholder={placeholder}
            value={inputValue}
            onChange={handleSearchInputChange}
            translate="no"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label="Buscar en el inventario"
            className={`header-search-input outline-none${inputValue ? ' has-clear' : ''}`}
          />
          {inputValue.length > 0 && (
            <button
              type="button"
              className="header-search-clear"
              onClick={() => {
                if (debounceTimerRef.current) {
                  clearTimeout(debounceTimerRef.current);
                  debounceTimerRef.current = null;
                }
                setInputValue('');
                onSearchChange?.('');
                searchInputRef.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
            >
              <X size={14} strokeWidth={2.25} />
            </button>
          )}
        </div>
      </div>

      <div className="header-actions shrink-0" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {/* CAMPANITA DE NOTIFICACIONES EN TIEMPO REAL (Oculta para rol 'usuario' y 'supervisor') */}
        {!isUsuario && !isSupervisor && (
          <NotificationBell
            onNavigateToSolicitudes={(targetData) => {
              if (onNavigate) {
                if (isCoordinador || targetData?.view === 'compras' || targetData?.section === 'compras') {
                  onNavigate('compras', { tab: targetData?.tab || 'pendientes', ...targetData });
                } else {
                  onNavigate('prestamos', targetData || { section: 'solicitudes' });
                }
              }
            }}
          />
        )}

        {/* SELECTOR DE PERFIL Y ROL INTERACTIVO */}
        <div style={{ position: 'relative' }} ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="user-profile-btn"
            title="Cambiar usuario o alternar rol para pruebas"
          >
            <UserAvatar
              nombre={currentUser?.nombre}
              avatarUrl={userAvatarUrl}
              size="w-7 h-7 min-w-[28px] min-h-[28px] max-w-[28px] max-h-[28px]"
              textSize="text-[11px]"
            />
            <div className="user-profile-info">
              <span className="user-profile-name">
                {currentUser?.nombre}
              </span>
              <span className={`badge-role ${currentUser?.rol || 'usuario'} ${getRolBadgeClass(currentUser?.rol)}`}>
                {currentUser?.rol}
              </span>
            </div>
            <ChevronDown className="user-profile-chevron" />
          </button>

          {/* MENÚ DESPLEGABLE DE ROLES Y USUARIOS */}
          {userDropdownOpen && (
            <div className="user-profile-dropdown" style={{ width: '280px' }}>
              {/* Tarjeta de usuario en sesión */}
              <div
                style={{
                  padding: '10px 10px 8px 10px',
                  borderBottom: '1px solid var(--line)',
                  marginBottom: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <UserAvatar
                    nombre={currentUser?.nombre}
                    avatarUrl={userAvatarUrl}
                    size="w-11 h-11 min-w-[44px] min-h-[44px] max-w-[44px] max-h-[44px]"
                    textSize="text-base"
                  />
                  <div style={{ overflow: 'hidden' }}>
                    <div style={{ fontWeight: 700, fontSize: '12.5px', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                      {currentUser?.nombre}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                      {currentUser?.email}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        marginTop: '4px',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                        overflow: 'hidden',
                      }}
                      title={userPhone || 'Sin teléfono registrado'}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '18px',
                          height: '18px',
                          borderRadius: '5px',
                          backgroundColor: userPhone ? 'rgba(171, 208, 55, 0.22)' : 'rgba(1, 58, 82, 0.08)',
                          color: userPhone ? '#4d7c0f' : '#6d6e71',
                          flexShrink: 0,
                        }}
                      >
                        <Phone size={10} style={{ width: '10px', height: '10px', strokeWidth: 2.2 }} />
                      </span>
                      <span
                        className="truncate"
                        style={{
                          fontSize: '11px',
                          fontWeight: userPhone ? 600 : 400,
                          color: userPhone ? 'var(--text-h, #013A53)' : 'var(--text-dim, #6D6E71)',
                        }}
                      >
                        {userPhone || 'Sin teléfono registrado'}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                  <span className={`badge-role ${currentUser?.rol || 'usuario'} ${getRolBadgeClass(currentUser?.rol)}`}>
                    {currentUser?.rol}
                  </span>
                  <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                    {currentUser?.sede || 'Medellín'}
                  </span>
                </div>
              </div>

              {/* BOTÓN ACTUALIZAR TELÉFONO */}
              <button
                type="button"
                onClick={() => {
                  setUserDropdownOpen(false);
                  setModalTelefonoAbierto(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--line, #E5E7EB)',
                  backgroundColor: 'var(--surface-2, #F8FAFC)',
                  fontFamily: "'Poppins', sans-serif",
                  cursor: 'pointer',
                  width: '100%',
                  margin: '6px 0 4px 0',
                  transition: 'all 0.15s ease',
                  boxSizing: 'border-box',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#ABD037';
                  e.currentTarget.style.backgroundColor = 'rgba(171, 208, 55, 0.12)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--line, #E5E7EB)';
                  e.currentTarget.style.backgroundColor = 'var(--surface-2, #F8FAFC)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(171, 208, 55, 0.22)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isDark ? '#ABD037' : '#013A53',
                      flexShrink: 0,
                    }}
                  >
                    <Phone size={13} style={{ width: '13px', height: '13px', strokeWidth: 2.2 }} />
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-h, #013A53)' }}>
                    Actualizar Teléfono
                  </span>
                </div>
                <ChevronRight size={14} style={{ width: '14px', height: '14px', color: 'var(--text-dim, #6D6E71)' }} />
              </button>

              {/* BOTÓN CAMBIAR MI CONTRASEÑA */}
              <button
                type="button"
                onClick={() => {
                  setUserDropdownOpen(false);
                  setModalPasswordAbierto(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '12px',
                  border: '1px solid var(--line, #E5E7EB)',
                  backgroundColor: 'var(--surface-2, #F8FAFC)',
                  fontFamily: "'Poppins', sans-serif",
                  cursor: 'pointer',
                  width: '100%',
                  margin: '4px 0 6px 0',
                  transition: 'all 0.15s ease',
                  boxSizing: 'border-box',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#9D4EDD';
                  e.currentTarget.style.backgroundColor = 'rgba(123, 44, 191, 0.1)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--line, #E5E7EB)';
                  e.currentTarget.style.backgroundColor = 'var(--surface-2, #F8FAFC)';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(123, 44, 191, 0.16)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isDark ? '#C084FC' : '#7B2CBF',
                      flexShrink: 0,
                    }}
                  >
                    <KeyRound size={13} style={{ width: '13px', height: '13px', strokeWidth: 2.2 }} />
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-h, #013A53)' }}>
                    Cambiar mi Contraseña
                  </span>
                </div>
                <ChevronRight size={14} style={{ width: '14px', height: '14px', color: 'var(--text-dim, #6D6E71)' }} />
              </button>

              {/* BOTÓN CERRAR SESIÓN */}
              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--line)' }}>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="user-logout-btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    width: '100%',
                    padding: '8px 10px',
                    color: '#f43f5e',
                    background: 'rgba(244, 63, 94, 0.08)',
                    border: '1px solid rgba(244, 63, 94, 0.25)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  title="Cerrar sesión y limpiar token JWT de este dispositivo"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-500" />
                  <span>Cerrar Sesión</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* BOTÓN SINCRONIZAR SUPABASE (Oculto para rol 'usuario') */}


        {/* SELECTOR DE TEMA CLARO / OSCURO */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="theme-toggle-btn inline-flex items-center justify-center gap-2 transition-all duration-300 active:scale-95 hover:border-[#ABD037] group"
            title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
            aria-label={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
          >
            <span
              className="theme-toggle-icon relative inline-flex items-center justify-center w-4 h-4 shrink-0"
              style={{ position: 'relative', width: '16px', height: '16px' }}
              aria-hidden="true"
            >
              <Moon
                size={16}
                strokeWidth={2.2}
                className={`theme-toggle-svg theme-toggle-moon absolute inset-0 w-4 h-4 transition-all duration-300 ${
                  isDark
                    ? 'is-hidden opacity-0 scale-0 -rotate-90'
                    : 'opacity-100 scale-100 rotate-0 group-hover:-rotate-12'
                }`}
              />
              <Sun
                size={16}
                strokeWidth={2.2}
                className={`theme-toggle-svg theme-toggle-sun absolute inset-0 w-4 h-4 transition-all duration-300 ${
                  isDark
                    ? 'opacity-100 scale-100 rotate-0 text-[#ABD037] group-hover:rotate-45'
                    : 'is-hidden opacity-0 scale-0 rotate-90'
                }`}
              />
            </span>
            <span className="header-action-text" style={{ whiteSpace: 'nowrap' }}>{isDark ? 'Modo Claro' : 'Modo Oscuro'}</span>
          </button>
        )}

        {/* DESCARGA EXCEL (Oculta para rol 'usuario') */}
        {!isUsuario && (
          <button
            type="button"
            onClick={handleExcelClick}
            disabled={exportState === 'exporting'}
            className={`btn-excel-header group inline-flex items-center justify-center gap-1.5 transition-all duration-300 ${
              exportState === 'exporting'
                ? 'is-exporting'
                : exportState === 'success'
                  ? 'is-success bg-[#ABD037] text-[#013A52] border-[#ABD037] font-semibold'
                  : 'is-idle active:scale-95'
            }`}
            title={
              exportState === 'exporting'
                ? 'Generando reporte consolidado Excel...'
                : exportState === 'success'
                  ? '¡Archivo Excel generado!'
                  : 'Descargar reporte consolidado en formato Excel'
            }
            aria-busy={exportState === 'exporting'}
          >
            {exportState === 'exporting' ? (
              <>
                <span
                  className="siga-spinner btn-excel-spinner w-3.5 h-3.5 rounded-full border-2 border-[#ABD037]/30 border-t-[#013A52] dark:border-t-[#ABD037]"
                  aria-hidden="true"
                />
                <span className="header-action-text">Generando...</span>
              </>
            ) : exportState === 'success' ? (
              <>
                <Check
                  size={15}
                  strokeWidth={2.5}
                  className="btn-excel-check-icon"
                  aria-hidden="true"
                />
                <span className="header-action-text">¡Listo!</span>
              </>
            ) : (
              <>
                <Download
                  size={15}
                  strokeWidth={2.2}
                  className="btn-excel-download-icon group-hover:translate-y-0.5 transition-transform duration-200"
                  aria-hidden="true"
                />
                <span className="header-action-text">Excel</span>
              </>
            )}
          </button>
        )}
      </div>

      <ModalCambiarPassword
        isOpen={modalPasswordAbierto}
        onClose={() => setModalPasswordAbierto(false)}
      />

      <ActualizarTelefonoModal
        isOpen={modalTelefonoAbierto}
        onClose={() => setModalTelefonoAbierto(false)}
      />
    </header>
  );
}
