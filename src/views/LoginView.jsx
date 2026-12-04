import { LogoBlanco, PROGRAM_ASSETS } from '../components/ProgramBadge';
import TrazoMoradoBg from '../assets/SIGA_FMO_Brand_Assets_PNG/Trazo_morado.png';
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sun,
  Moon,
  AlertCircle,
  HelpCircle,
  X,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FLOATING_PROGRAM_BADGES = [
  {
    key: 'NT',
    title: 'Nuevas Tecnologías (NT)',
    src: PROGRAM_ASSETS.NT.circleSrc,
    style: { top: '-28px', left: '26%', width: '56px', height: '56px' },
    delay: '0s',
  },
  {
    key: 'ROB',
    title: 'Robótica (ROB)',
    src: PROGRAM_ASSETS.ROB.circleSrc,
    style: { top: '-36px', left: '48%', transform: 'translateX(-50%)', width: '64px', height: '64px' },
    delay: '0.7s',
  },
  {
    key: 'BE',
    title: 'Becas (BE)',
    src: PROGRAM_ASSETS.BE.circleSrc,
    style: { top: '-28px', right: '24%', width: '56px', height: '56px' },
    delay: '1.4s',
  },
  {
    key: 'HSPV',
    title: 'Habilidades para la Vida (HSPV)',
    src: PROGRAM_ASSETS.HSPV.circleSrc,
    style: { bottom: '64px', left: '-28px', width: '56px', height: '56px' },
    delay: '2.1s',
  },
  {
    key: 'TL',
    title: 'TeachLabs (TL)',
    src: PROGRAM_ASSETS.TL.circleSrc,
    style: { bottom: '-32px', left: '46%', transform: 'translateX(-50%)', width: '64px', height: '64px' },
    delay: '2.8s',
  },
  {
    key: 'INGLES',
    title: 'Inglés (INGLES)',
    src: PROGRAM_ASSETS.INGLES.circleSrc,
    style: { bottom: '-28px', right: '-24px', width: '56px', height: '56px' },
    delay: '3.5s',
  },
];

const VISORTH_STRIPE_COLORS = ['#EF4625', '#F9B217', '#00ABCC', '#73479C', '#103B56', '#ABD037'];

export default function LoginView({ theme = 'light', onToggleTheme }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, currentUser, authLoading, sessionExpiredMessage, setSessionExpiredMessage } = useAuth();

  // Helper para normalizar el motivo de cierre de sesión desde sessionStorage o AuthContext
  const resolveLogoutReason = () => {
    try {
      const logoutReason = sessionStorage.getItem('logout_reason');
      const legacyReason = sessionStorage.getItem('siga_session_expired_reason');
      const expiredMsg = sessionStorage.getItem('siga_session_expired');

      if (logoutReason === 'inactivity' || legacyReason === 'inactividad') {
        return 'inactividad';
      }
      if (logoutReason === 'token_expired' || legacyReason === 'token_caducado') {
        return 'token_caducado';
      }
      if (logoutReason) {
        return String(logoutReason).toLowerCase().includes('inactiv') ? 'inactividad' : 'token_caducado';
      }
      if (expiredMsg) {
        const str = String(expiredMsg).toLowerCase();
        return str.includes('inactiv') || str.includes('1 hora') || str.includes('2 hora') ? 'inactividad' : 'token_caducado';
      }
      return null;
    } catch {
      return null;
    }
  };

  // Estado persistente para el motivo del cierre automático de sesión ('inactividad' o 'token_caducado')
  const [expiredReason, setExpiredReason] = useState(resolveLogoutReason);

  const [errorMsg, setErrorMsg] = useState('');

  // Leer bandera persistente al montar (sin borrarla automáticamente para permitir lectura tranquila)
  useEffect(() => {
    const detected = resolveLogoutReason();
    if (detected) {
      setExpiredReason(detected);
    }
  }, []);

  // Sincronizar advertencia de sesión caducada desde AuthContext si llega dinámicamente
  useEffect(() => {
    if (sessionExpiredMessage) {
      const str = String(sessionExpiredMessage).toLowerCase();
      const resolved = str.includes('inactiv') || str.includes('1 hora') || str.includes('2 hora') ? 'inactividad' : 'token_caducado';
      setExpiredReason(resolved);
    }
  }, [sessionExpiredMessage]);

  // Cerrar el banner de sesión expirada manualmente y limpiar sessionStorage
  const handleCloseExpiredBanner = () => {
    setExpiredReason(null);
    try {
      sessionStorage.removeItem('logout_reason');
      sessionStorage.removeItem('siga_session_expired_reason');
      sessionStorage.removeItem('siga_session_expired');
      if (setSessionExpiredMessage) setSessionExpiredMessage('');
    } catch (_) { }
  };

  // El tema se rige directamente por la propiedad activa
  const isDark = theme === 'dark';

  // Si ya está autenticado, redirigir al panel correspondiente
  useEffect(() => {
    if (isAuthenticated && currentUser) {
      const from = location.state?.from?.pathname || '/';
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, currentUser, navigate, location]);

  // Manejador robusto para alternar tema (propaga el evento para transición circular)
  const handleToggleTheme = (e) => {
    if (typeof onToggleTheme === 'function') {
      onToggleTheme(e);
    } else {
      const newTheme = isDark ? 'light' : 'dark';
      const root = document.documentElement;
      root.setAttribute('data-theme', newTheme);
      if (newTheme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      localStorage.setItem('siga_theme', newTheme);
      localStorage.setItem('marina_orth_theme', newTheme);
    }
  };

  // Estados del formulario
  const [identificador, setIdentificador] = useState(() => {
    try {
      return localStorage.getItem('siga_remember_user') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [recordar, setRecordar] = useState(() => {
    try {
      return !!localStorage.getItem('siga_remember_user');
    } catch {
      return false;
    }
  });

  const [cargando, setCargando] = useState(false);
  const [shakeCard, setShakeCard] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  // Manejador de inicio de sesión
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (cargando || authLoading) return;
    setErrorMsg('');
    setShakeCard(false);
    setCargando(true);

    try {
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        sessionStorage.setItem('siga_welcome_transition', '1');
      }
    } catch (_) { }

    try {
      const result = await login({
        identifier: identificador,
        password,
        remember: recordar,
      });

      if (result?.success) {
        setExpiredReason(null);
        try {
          sessionStorage.removeItem('logout_reason');
          sessionStorage.removeItem('siga_session_expired_reason');
          sessionStorage.removeItem('siga_session_expired');
          if (setSessionExpiredMessage) setSessionExpiredMessage('');
        } catch (_) { }
        const from = location.state?.from?.pathname || (result.user?.rol === 'usuario' ? '/mi-panel' : '/');
        navigate(from, { replace: true });
      } else {
        try {
          sessionStorage.removeItem('siga_welcome_transition');
        } catch (_) { }
      }
    } catch (err) {
      try {
        sessionStorage.removeItem('siga_welcome_transition');
      } catch (_) { }
      console.error('Error al iniciar sesión:', err);
      setErrorMsg(
        err.response?.data?.message ||
        err.message ||
        'Credenciales incorrectas. Verifica tu correo o documento y contraseña.'
      );
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setShakeCard(true));
      } else {
        setShakeCard(true);
      }
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="login-page-container login-page-visorth">
      {/* Marca de agua institucional Visorth con Trazo_morado.png */}
      <div className="login-watermark-layer" aria-hidden="true">
        <img
          src={TrazoMoradoBg}
          alt=""
          className="login-watermark-img"
        />
      </div>

      {/* Botón píldora traslúcida de Modo Claro / Modo Oscuro */}
      <button
        type="button"
        onClick={handleToggleTheme}
        className="theme-toggle-floating-btn login-theme-pill"
        title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
        aria-label="Alternar tema visual"
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4" style={{ width: '16px', height: '16px', color: '#ABD037' }} />
            <span>Modo Claro</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4" style={{ width: '16px', height: '16px', color: '#ABD037' }} />
            <span>Modo Oscuro</span>
          </>
        )}
      </button>

      {/* Escenario central con tarjeta flotante + 6 íconos circulares de programas FMO */}
      <div className="login-main-stage">
        {/* Fila compacta en móviles (< 820px) para evitar superposición sobre los inputs */}
        <div className="login-mobile-badges-row" aria-label="Programas oficiales Fundación Marina Orth">
          {FLOATING_PROGRAM_BADGES.map((badge) => (
            <div key={`mobile-${badge.key}`} className="login-mobile-badge" title={badge.title}>
              <img
                src={badge.src}
                alt={badge.title}
                width={40}
                height={40}
                loading="eager"
                decoding="sync"
                className="object-contain"
              />
            </div>
          ))}
        </div>

        <div
          className={`login-card-frame ${shakeCard ? 'animate-login-shake' : ''}`}
          onAnimationEnd={() => setShakeCard(false)}
        >
          {/* Los 6 íconos oficiales circulares flotando sobre los bordes (escritorio) */}
          {FLOATING_PROGRAM_BADGES.map((badge) => {
            const badgeSize = parseInt(badge.style?.width, 10) || 56;
            return (
              <div
                key={badge.key}
                className="login-floating-badge-wrap"
                style={badge.style}
                title={badge.title}
              >
                <div className="login-floating-badge-float" style={{ animationDelay: badge.delay }}>
                  <div className="login-floating-badge-inner">
                    <img
                      src={badge.src}
                      alt={badge.title}
                      width={badgeSize}
                      height={badgeSize}
                      loading="eager"
                      decoding="sync"
                      className="object-contain"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Tarjeta Principal Dividida estilo Visorth */}
          <div className="visorth-login-grid">
            {/* Panel Izquierdo de Marca (Degradado #7B2CBF -> #5A189A + Logo Blanco) */}
            <div className="login-left-brand-panel">
              <svg
                viewBox="0 0 320 160"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: '-14px',
                  bottom: '-14px',
                  width: '240px',
                  height: '120px',
                  pointerEvents: 'none',
                }}
              >
                <path
                  d="M320 160H30C78 128 118 98 168 94C218 90 250 56 286 24C302 10 312 4 320 0V160Z"
                  fill="#ABD037"
                  fillOpacity="0.22"
                />
                <path
                  d="M320 160H96C136 136 168 114 214 110C256 106 284 78 320 48V160Z"
                  fill="#ABD037"
                  fillOpacity="0.4"
                />
              </svg>

              <div style={{ position: 'relative', zIndex: 2 }}>
                <img
                  src={LogoBlanco}
                  alt="Fundación Marina Orth"
                  style={{
                    width: '100%',
                    maxWidth: '215px',
                    height: 'auto',
                    objectFit: 'contain',
                    margin: '0 auto 1.4rem auto',
                    display: 'block',
                  }}
                />
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '9999px',
                    display: 'inline-block',
                    backgroundColor: '#ABD037',
                    color: '#013A53',
                    marginBottom: '0.85rem',
                  }}
                >
                  SIGA-FMO · V2.0
                </span>
                <h2
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: 800,
                    lineHeight: 1.24,
                    color: '#FFFFFF',
                    margin: '0 0 0.65rem 0',
                  }}
                >
                  Sistema de Inventario, Préstamos y Compras STEAM
                </h2>
                <p
                  style={{
                    fontSize: '0.85rem',
                    lineHeight: 1.55,
                    color: 'rgba(255, 255, 255, 0.88)',
                    margin: 0,
                  }}
                >
                  Control institucional de activos tecnológicos, electrónica, consumibles, mobiliario y dotaciones por sede.
                </p>
              </div>

              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  fontSize: '0.75rem',
                  color: 'rgba(255, 255, 255, 0.8)',
                  borderTop: '1px solid rgba(255, 255, 255, 0.22)',
                  paddingTop: '0.9rem',
                }}
              >
                Fundación Marina Orth · Educando para el futuro
              </div>
            </div>

            {/* Panel Derecho de Formulario traslúcido/esmerilado */}
            <div
              className="login-right-form-panel"
              style={{
                backgroundColor: isDark ? 'rgba(31, 22, 51, 0.92)' : 'rgba(255, 255, 255, 0.92)',
                color: isDark ? '#F8FAFC' : '#013A53',
              }}
            >
              <div style={{ marginBottom: '1.4rem' }}>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: isDark ? '#C084FC' : '#7B2CBF',
                  }}
                >
                  PORTAL INSTITUCIONAL
                </span>
                <h1
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: 800,
                    lineHeight: '2rem',
                    margin: '0.2rem 0 0 0',
                    color: isDark ? '#FFFFFF' : '#013A53',
                  }}
                >
                  Iniciar Sesión
                </h1>
                <p
                  style={{
                    fontSize: '0.825rem',
                    marginTop: '0.25rem',
                    marginBottom: 0,
                    color: isDark ? '#CBD5E1' : '#6D6E71',
                  }}
                >
                  Ingresa tus credenciales oficiales para continuar
                </p>
              </div>

        {/* Banner de alerta destacado por inactividad (2 Horas) o token caducado */}
        {expiredReason && (
          <div
            style={{
              marginBottom: '1.25rem',
              padding: '0.875rem 1rem',
              borderRadius: '0.875rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.75rem',
              fontFamily: "'Poppins', sans-serif",
              backgroundColor: expiredReason === 'inactividad'
                ? (isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7')
                : (isDark ? 'rgba(244, 63, 94, 0.15)' : '#FFF1F2'),
              borderColor: expiredReason === 'inactividad'
                ? (isDark ? 'rgba(245, 158, 11, 0.45)' : '#FCD34D')
                : (isDark ? 'rgba(244, 63, 94, 0.45)' : '#FECDD3'),
              borderWidth: '1px',
              borderStyle: 'solid',
              boxShadow: isDark
                ? '0 4px 14px rgba(0, 0, 0, 0.3)'
                : '0 2px 8px rgba(0, 0, 0, 0.05)',
            }}
          >
            {expiredReason === 'inactividad' ? (
              <Clock
                size={20}
                style={{
                  color: isDark ? '#FBBF24' : '#D97706',
                  flexShrink: 0,
                  marginTop: '2px',
                }}
              />
            ) : (
              <AlertCircle
                size={20}
                style={{
                  color: isDark ? '#FB7185' : '#E11D48',
                  flexShrink: 0,
                  marginTop: '2px',
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  lineHeight: '1.3',
                  marginBottom: '0.25rem',
                  fontFamily: "'Poppins', sans-serif",
                  color: expiredReason === 'inactividad'
                    ? (isDark ? '#FBBF24' : '#92400E')
                    : (isDark ? '#FB7185' : '#9F1239'),
                }}
              >
                {expiredReason === 'inactividad'
                  ? 'Sesión cerrada por inactividad'
                  : 'Tu sesión ha expirado'}
              </div>
              <div
                style={{
                  fontSize: '0.785rem',
                  lineHeight: '1.45',
                  fontFamily: "'Poppins', sans-serif",
                  color: expiredReason === 'inactividad'
                    ? (isDark ? '#FEF3C7' : '#78350F')
                    : (isDark ? '#FFE4E6' : '#881337'),
                }}
              >
                {expiredReason === 'inactividad'
                  ? 'Tu sesión se cerró automáticamente tras 1 hora de inactividad por seguridad. Vuelve a iniciar sesión para continuar.'
                  : 'Tus credenciales vencieron. Inicia sesión nuevamente para guardar o consultar cambios.'}
              </div>
              <div style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleCloseExpiredBanner}
                  style={{
                    padding: '4px 12px',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    fontFamily: "'Poppins', sans-serif",
                    cursor: 'pointer',
                    border: '1px solid',
                    borderColor: expiredReason === 'inactividad'
                      ? (isDark ? 'rgba(251, 191, 36, 0.5)' : '#D97706')
                      : (isDark ? 'rgba(251, 113, 133, 0.5)' : '#E11D48'),
                    backgroundColor: expiredReason === 'inactividad'
                      ? (isDark ? 'rgba(245, 158, 11, 0.25)' : '#FDE68A')
                      : (isDark ? 'rgba(244, 63, 94, 0.25)' : '#FECDD3'),
                    color: expiredReason === 'inactividad'
                      ? (isDark ? '#FEF3C7' : '#78350F')
                      : (isDark ? '#FFE4E6' : '#881337'),
                    transition: 'all 0.15s ease',
                  }}
                >
                  Entendido
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseExpiredBanner}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: '6px',
                color: expiredReason === 'inactividad'
                  ? (isDark ? '#FDE68A' : '#92400E')
                  : (isDark ? '#FDA4AF' : '#9F1239'),
                opacity: 0.8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'opacity 0.2s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.8')}
              title="Cerrar aviso"
              aria-label="Cerrar aviso"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Alerta de error si falla la validación */}
        {errorMsg && !expiredReason && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.75rem',
              borderRadius: '0.75rem',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              fontSize: '0.75rem',
              backgroundColor: isDark ? 'rgba(76, 5, 25, 0.4)' : '#FFF1F2',
              borderColor: isDark ? '#9F1239' : '#FECDD3',
              borderWidth: '1px',
              borderStyle: 'solid',
              color: isDark ? '#FDA4AF' : '#BE123C',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div style={{ lineHeight: '1.4' }}>{errorMsg}</div>
          </div>
        )}

        {/* 3. Formulario con Iconos Integrados Dentro del Input */}
        <form onSubmit={handleSubmit}>
          {/* Campo Usuario / Documento */}
          <div style={{ marginBottom: '1rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.75rem',
                fontWeight: 700,
                marginBottom: '0.375rem',
                color: isDark ? '#CBD5E1' : '#334155',
              }}
            >
              Correo electrónico o documento
            </label>
            <div style={{ position: 'relative', width: '100%' }}>
              <span
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  paddingLeft: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  pointerEvents: 'none',
                  color: isDark ? '#94A3B8' : '#94A3B8',
                }}
              >
                <Mail className="w-5 h-5" style={{ width: '18px', height: '18px' }} />
              </span>
              <input
                type="text"
                value={identificador}
                onChange={(e) => setIdentificador(e.target.value)}
                placeholder="ej. santiago.ortiz@fmo.org o 100123456"
                style={{
                  width: '100%',
                  paddingLeft: '40px',
                  paddingRight: '16px',
                  paddingTop: '10px',
                  paddingBottom: '10px',
                  fontSize: '0.875rem',
                  borderRadius: '12px',
                  boxSizing: 'border-box',
                  backgroundColor: isDark ? '#271C3F' : '#FFFFFF',
                  border: isDark ? '1px solid #352654' : '1px solid #CBD5E1',
                  color: isDark ? '#F8FAFC' : '#013A53',
                  outline: 'none',
                  transition: 'all 0.15s ease',
                }}
                required
              />
            </div>
          </div>

          {/* Campo Contraseña */}
          <div style={{ marginBottom: '1rem' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.75rem',
                fontWeight: 700,
                marginBottom: '0.375rem',
                color: isDark ? '#CBD5E1' : '#334155',
              }}
            >
              Contraseña
            </label>
            <div style={{ position: 'relative', width: '100%' }}>
              <span
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  paddingLeft: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  pointerEvents: 'none',
                  color: isDark ? '#64748B' : '#94A3B8',
                }}
              >
                <Lock className="w-5 h-5" style={{ width: '18px', height: '18px' }} />
              </span>
              <input
                type={mostrarPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                style={{
                  width: '100%',
                  paddingLeft: '40px',
                  paddingRight: '44px',
                  paddingTop: '10px',
                  paddingBottom: '10px',
                  fontSize: '0.875rem',
                  borderRadius: '12px',
                  boxSizing: 'border-box',
                  backgroundColor: isDark ? '#271C3F' : '#FFFFFF',
                  border: isDark ? '1px solid #352654' : '1px solid #CBD5E1',
                  color: isDark ? '#F8FAFC' : '#013A53',
                  outline: 'none',
                  transition: 'all 0.15s ease',
                }}
                required
              />
              <button
                type="button"
                onClick={() => setMostrarPassword(!mostrarPassword)}
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  right: 0,
                  paddingRight: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  color: isDark ? '#94A3B8' : '#64748B',
                }}
                title={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                tabIndex={-1}
              >
                {mostrarPassword ? (
                  <EyeOff className="w-5 h-5" style={{ width: '18px', height: '18px' }} />
                ) : (
                  <Eye className="w-5 h-5" style={{ width: '18px', height: '18px' }} />
                )}
              </button>
            </div>
          </div>

          {/* 4. Checkbox y Enlace Auxiliar en una Sola Línea */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.75rem',
              marginBottom: '1.5rem',
              gap: '0.5rem',
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                color: isDark ? '#CBD5E1' : '#6D6E71',
              }}
            >
              <input
                type="checkbox"
                checked={recordar}
                onChange={(e) => setRecordar(e.target.checked)}
                style={{ cursor: 'pointer', accentColor: '#ABD037', width: '15px', height: '15px' }}
              />
              <span>Recordar sesión</span>
            </label>
            <button
              type="button"
              onClick={() => setShowForgotModal(true)}
              style={{
                background: 'transparent',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                color: isDark ? '#C084FC' : '#7B2CBF',
                textDecoration: 'underline',
              }}
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          {/* 5. Botón de Inicio de Sesión */}
          <button
            type="submit"
            disabled={cargando || authLoading}
            style={{
              width: '100%',
              padding: '12px 16px',
              borderRadius: '12px',
              fontWeight: 700,
              color: '#FFFFFF',
              backgroundColor: '#7B2CBF',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              fontSize: '0.875rem',
              cursor: cargando || authLoading ? 'not-allowed' : 'pointer',
              opacity: cargando || authLoading ? 0.85 : 1,
              boxShadow: '0 8px 20px -4px rgba(123, 44, 191, 0.45)',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              if (!cargando && !authLoading) e.currentTarget.style.backgroundColor = '#5A189A';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#7B2CBF';
            }}
          >
            {cargando || authLoading ? (
              <>
                <div
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    border: '2px solid #ABD037',
                    borderTopColor: 'transparent',
                    animation: 'spin 0.6s linear infinite',
                  }}
                ></div>
                <span>Validando Sesión...</span>
              </>
            ) : (
              <>
                <span>Iniciar Sesión</span>
                <ArrowRight className="w-4 h-4" style={{ width: '16px', height: '16px', color: '#ABD037' }} />
              </>
            )}
          </button>
            </form>
            </div>
          </div>
        </div>
      </div>

      {/* Franja multicolor institucional + Footer oscuro Visorth */}
      <footer className="login-bottom-chrome">
        <div className="login-stripe-6" aria-hidden="true">
          {VISORTH_STRIPE_COLORS.map((hex) => (
            <div key={hex} style={{ backgroundColor: hex, height: '100%' }} />
          ))}
        </div>
        <div className="login-footer-dark">
          <span>© 2026 Fundación Marina Orth</span>
          <span>Acceso exclusivo para el equipo de la Fundación</span>
        </div>
      </footer>

      {/* Modal Informativo de Recuperación de Contraseña */}
      {showForgotModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            backgroundColor: 'rgba(2, 6, 23, 0.7)',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => setShowForgotModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '24rem',
              borderRadius: '20px',
              overflow: 'hidden',
              position: 'relative',
              backgroundColor: isDark ? '#1F1633' : '#FFFFFF',
              borderColor: isDark ? '#352654' : '#E5E7EB',
              borderWidth: '1px',
              borderStyle: 'solid',
              color: isDark ? '#F8FAFC' : '#013A53',
              boxShadow: '0 24px 48px -12px rgba(90, 24, 154, 0.35)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #7B2CBF 0%, #5A189A 100%)',
                padding: '18px 22px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <HelpCircle className="w-5 h-5" style={{ color: '#ABD037' }} />
                <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#FFFFFF' }}>
                  Recuperar Contraseña
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '28px',
                  height: '28px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#FFFFFF',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div style={{ padding: '1.35rem 1.5rem 1.5rem' }}>
              <p
                style={{
                  fontSize: '0.78rem',
                  lineHeight: '1.3rem',
                  marginBottom: '1rem',
                  marginTop: 0,
                  color: isDark ? '#CBD5E1' : '#6D6E71',
                }}
              >
                Para restablecer tus credenciales institucionales, contacta al soporte tecnológico de la
                Fundación Marina Orth o a tu supervisor de sede.
              </p>

              <div
                style={{
                  padding: '0.75rem',
                  borderRadius: '0.75rem',
                  fontSize: '0.75rem',
                  marginBottom: '1.25rem',
                  backgroundColor: isDark ? '#271C3F' : '#F4F4F2',
                  border: isDark ? '1px solid #352654' : '1px solid #E5E7EB',
                }}
              >
                <p
                  style={{ color: isDark ? '#F8FAFC' : '#013A53', margin: '0 0 4px 0', fontWeight: 700 }}
                >
                  Coordinación Tecnológica FMO:
                </p>
                <p
                  style={{ color: isDark ? '#CBD5E1' : '#6D6E71', margin: 0 }}
                >
                  Correo:{' '}
                  <a
                    href="mailto:sgaleano@fundaorth.org"
                    style={{ color: isDark ? '#ABD037' : '#7B2CBF', fontWeight: 700, textDecoration: 'underline' }}
                  >
                    sgaleano@fundaorth.org
                  </a>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  borderRadius: '12px',
                  fontWeight: 700,
                  color: '#013A53',
                  backgroundColor: '#ABD037',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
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
