import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound, X, Eye, EyeOff, Check, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { API_BASE_URL, getAuthToken } from '../../services/inventoryApi';
import { TOKEN_REFRESHED_EVENT } from '../../services/sessionManager';

// forzado = true: primer ingreso o contraseña genérica; no se puede cerrar hasta cambiarla
export default function ModalCambiarPassword({ isOpen, onClose, forzado = false }) {
  const { currentUser, logout } = useAuth();
  const { addToast } = useToast();

  const [passwordActual, setPasswordActual] = useState('');
  const [nuevaPassword, setNuevaPassword] = useState('');
  const [confirmarPassword, setConfirmarPassword] = useState('');

  const [showActual, setShowActual] = useState(false);
  const [showNueva, setShowNueva] = useState(false);
  const [showConfirmar, setShowConfirmar] = useState(false);

  const [errorBanner, setErrorBanner] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Cerrar con Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !submitting) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, submitting]);

  // Validación reactiva de cada requisito
  const reqMinLength = nuevaPassword.length >= 8;
  const reqUpperLower = /[A-Z]/.test(nuevaPassword) && /[a-z]/.test(nuevaPassword);
  const reqNumber = /[0-9]/.test(nuevaPassword);
  const reqSpecial = /[@$!%*?&#._-]/.test(nuevaPassword);
  const reqMatch = Boolean(nuevaPassword && confirmarPassword && nuevaPassword === confirmarPassword);
  const reqDifferent = Boolean(nuevaPassword && passwordActual && nuevaPassword !== passwordActual);

  // Requisitos 100% cumplidos
  const isFormValid = useMemo(() => {
    return (
      Boolean(passwordActual) &&
      reqMinLength &&
      reqUpperLower &&
      reqNumber &&
      reqSpecial &&
      reqMatch &&
      reqDifferent
    );
  }, [passwordActual, reqMinLength, reqUpperLower, reqNumber, reqSpecial, reqMatch, reqDifferent]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting || forzado) return;
    setErrorBanner('');
    setPasswordActual('');
    setNuevaPassword('');
    setConfirmarPassword('');
    setShowActual(false);
    setShowNueva(false);
    setShowConfirmar(false);
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFormValid || submitting) return;

    setErrorBanner('');
    setSubmitting(true);

    try {
      const token = getAuthToken();
      let responseOk = false;
      let responseMsg = '';

      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/cambiar-password`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            password_actual: passwordActual,
            nueva_password: nuevaPassword,
            documento: currentUser?.documento,
            email: currentUser?.email,
          }),
        });

        const data = await res.json().catch(() => null);

        if (res.ok && (data?.success || res.status === 200 || res.status === 204)) {
          responseOk = true;
          // El servidor entrega una sesión nueva (sin el cambio de contraseña pendiente)
          if (data?.token) {
            localStorage.setItem('siga_token', data.token);
            if (data.supabase_token) {
              localStorage.setItem('siga_supabase_token', data.supabase_token);
            }
            if (data.usuario) {
              try {
                const previo = JSON.parse(localStorage.getItem('siga_current_user') || '{}');
                const actualizado = { ...previo, ...data.usuario, debe_cambiar_password: false };
                localStorage.setItem('siga_current_user', JSON.stringify(actualizado));
                localStorage.setItem('siga_user', JSON.stringify(actualizado));
              } catch (_) {}
            }
            window.dispatchEvent(
              new CustomEvent(TOKEN_REFRESHED_EVENT, {
                detail: { token: data.token, usuario: { ...(data.usuario || {}), debe_cambiar_password: false } },
              })
            );
            // Cargar el inventario ahora que la sesión quedó habilitada
            window.dispatchEvent(new CustomEvent('siga:inventario_actualizado'));
          }
        } else {
          responseMsg = data?.message || data?.error || (res.status === 401 ? 'Contraseña actual incorrecta.' : 'No fue posible actualizar la contraseña.');
        }
      } catch (networkErr) {
        // Sin conexión no se puede cambiar la contraseña (ya no hay validación local de demostración)
        responseMsg = 'No se pudo conectar con el servidor. Si estuvo inactivo puede tardar hasta un minuto en despertar; intenta de nuevo.';
      }

      if (responseOk) {
        // Éxito: cerrar modal, limpiar y notificar toast
        setPasswordActual('');
        setNuevaPassword('');
        setConfirmarPassword('');
        setErrorBanner('');
        onClose();

        addToast({
          type: 'success',
          iconType: 'check',
          title: '¡Contraseña actualizada correctamente!',
          message: 'Tu clave de acceso institucional ha sido modificada con éxito.',
        });
      } else {
        setErrorBanner(responseMsg || 'Contraseña actual incorrecta o formato inválido.');
      }
    } catch (err) {
      setErrorBanner(err.message || 'Error inesperado al conectar con el servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(2, 6, 23, 0.5)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-[400px] w-full overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
        style={{
          borderRadius: '16px',
          maxWidth: '400px',
          width: '100%',
          overflow: 'hidden',
          backgroundColor: 'var(--surface, #1e293b)',
          borderColor: 'var(--line, #334155)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.55)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera Visorth */}
        <div
          className="visorth-modal-header p-4 pb-3 flex items-center justify-between"
          style={{
            padding: '16px 20px',
            background: 'linear-gradient(135deg, #7B2CBF 0%, #5A189A 100%)',
            borderBottom: '2px solid rgba(171, 208, 55, 0.45)',
            color: '#FFFFFF',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'rgba(171, 208, 55, 0.22)',
                color: '#ABD037',
              }}
            >
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <span
                style={{
                  fontSize: '10px',
                  color: '#ABD037',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  display: 'block',
                  lineHeight: 1.2,
                }}
              >
                Seguridad de Acceso
              </span>
              <h3
                className="font-bold leading-tight"
                style={{ margin: '1px 0 0 0', fontSize: '15px', color: '#FFFFFF' }}
              >
                {forzado ? 'Crea tu nueva contraseña' : 'Cambiar Contraseña'}
              </h3>
            </div>
          </div>
          {!forzado && (
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer border-0 bg-transparent"
            style={{
              padding: '6px',
              borderRadius: '8px',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-dim, #94a3b8)',
              cursor: 'pointer',
            }}
            title="Cerrar modal"
          >
            <X className="w-4 h-4" />
          </button>
          )}
        </div>

        {forzado && (
          <div
            style={{
              margin: '12px 16px 0 16px',
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'rgba(59, 130, 246, 0.10)',
              border: '1px solid rgba(59, 130, 246, 0.3)',
              fontSize: '12.5px',
              lineHeight: 1.45,
              color: 'var(--text, #e2e8f0)',
            }}
          >
            Estás usando una contraseña inicial o genérica. Por seguridad, crea una contraseña personal para continuar.
            En "Contraseña actual" escribe la que usaste para entrar.
          </div>
        )}

        {/* Banner de Error Suave */}
        {errorBanner && (
          <div
            className="mx-4 mt-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-2"
            style={{
              margin: '12px 16px 0 16px',
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }}
          >
            <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
            <div className="text-xs font-medium text-red-600 dark:text-red-300">
              {errorBanner}
            </div>
          </div>
        )}

        {/* Cuerpo del Formulario */}
        <form onSubmit={handleSubmit} className="flex flex-col" style={{ display: 'flex', flexDirection: 'column', margin: 0 }}>
          <div
            className="p-4 space-y-3.5 overflow-y-auto max-h-[calc(85vh-140px)]"
            style={{
              padding: '14px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {/* Campo 1: Contraseña Actual */}
            <div>
              <label
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--text-dim, #94a3b8)',
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                Contraseña Actual <span className="text-red-500">*</span>
              </label>
              <div className="relative" style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showActual ? 'text' : 'password'}
                  value={passwordActual}
                  onChange={(e) => {
                    setPasswordActual(e.target.value);
                    if (errorBanner) setErrorBanner('');
                  }}
                  placeholder="Ingresa tu contraseña actual"
                  required
                  className="w-full px-3 py-2 pr-10 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#84CC16] focus:border-[#84CC16] outline-none transition-all text-slate-800 dark:text-slate-100"
                  style={{
                    width: '100%',
                    padding: '8px 38px 8px 12px',
                    fontSize: '12.5px',
                    borderRadius: '10px',
                    border: '1px solid var(--line, #334155)',
                    backgroundColor: 'var(--bg, #0f172a)',
                    color: 'var(--text, #f8fafc)',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowActual(!showActual)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer border-0 bg-transparent"
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-dim, #94a3b8)',
                    zIndex: 2,
                  }}
                  tabIndex={-1}
                  title={showActual ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showActual ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Campo 2: Nueva Contraseña */}
            <div>
              <label
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--text-dim, #94a3b8)',
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                Nueva Contraseña <span className="text-red-500">*</span>
              </label>
              <div className="relative" style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showNueva ? 'text' : 'password'}
                  value={nuevaPassword}
                  onChange={(e) => {
                    setNuevaPassword(e.target.value);
                    if (errorBanner) setErrorBanner('');
                  }}
                  placeholder="Crea una contraseña segura"
                  required
                  className="w-full px-3 py-2 pr-10 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#84CC16] focus:border-[#84CC16] outline-none transition-all text-slate-800 dark:text-slate-100"
                  style={{
                    width: '100%',
                    padding: '8px 38px 8px 12px',
                    fontSize: '12.5px',
                    borderRadius: '10px',
                    border: '1px solid var(--line, #334155)',
                    backgroundColor: 'var(--bg, #0f172a)',
                    color: 'var(--text, #f8fafc)',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowNueva(!showNueva)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer border-0 bg-transparent"
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-dim, #94a3b8)',
                    zIndex: 2,
                  }}
                  tabIndex={-1}
                  title={showNueva ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showNueva ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Checklist Dinámico de Requisitos */}
            <div
              className="p-3 rounded-xl border border-slate-100 dark:border-slate-800"
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: 'var(--surface-2, rgba(15, 23, 42, 0.6))',
                border: '1px solid var(--line, #334155)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: 'var(--text-muted, #64748b)',
                  display: 'block',
                }}
              >
                Requisitos de seguridad
              </span>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '4px 10px',
                  fontSize: '11px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqMinLength ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqMinLength ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqMinLength ? '✓' : '○'}</span>
                  <span>Mínimo 8 caracteres</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqUpperLower ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqUpperLower ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqUpperLower ? '✓' : '○'}</span>
                  <span>Mayúscula y minúscula</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqNumber ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqNumber ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqNumber ? '✓' : '○'}</span>
                  <span>Al menos un número</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqSpecial ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqSpecial ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqSpecial ? '✓' : '○'}</span>
                  <span>Carácter especial</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqMatch ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqMatch ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqMatch ? '✓' : '○'}</span>
                  <span>Contraseñas coinciden</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    color: reqDifferent ? '#84CC16' : 'var(--text-dim, #94a3b8)',
                    fontWeight: reqDifferent ? 600 : 400,
                    transition: 'color 0.15s ease',
                  }}
                >
                  <span>{reqDifferent ? '✓' : '○'}</span>
                  <span>Diferente a la actual</span>
                </div>
              </div>
            </div>

            {/* Campo 3: Confirmar Nueva Contraseña */}
            <div>
              <label
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--text-dim, #94a3b8)',
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                Confirmar Nueva Contraseña <span className="text-red-500">*</span>
              </label>
              <div className="relative" style={{ position: 'relative', width: '100%' }}>
                <input
                  type={showConfirmar ? 'text' : 'password'}
                  value={confirmarPassword}
                  onChange={(e) => {
                    setConfirmarPassword(e.target.value);
                    if (errorBanner) setErrorBanner('');
                  }}
                  placeholder="Repite la nueva contraseña"
                  required
                  className="w-full px-3 py-2 pr-10 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#84CC16] focus:border-[#84CC16] outline-none transition-all text-slate-800 dark:text-slate-100"
                  style={{
                    width: '100%',
                    padding: '8px 38px 8px 12px',
                    fontSize: '12.5px',
                    borderRadius: '10px',
                    border: '1px solid var(--line, #334155)',
                    backgroundColor: 'var(--bg, #0f172a)',
                    color: 'var(--text, #f8fafc)',
                    boxSizing: 'border-box',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmar(!showConfirmar)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer border-0 bg-transparent"
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-dim, #94a3b8)',
                    zIndex: 2,
                  }}
                  tabIndex={-1}
                  title={showConfirmar ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showConfirmar ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Pie Fijo con Color Adaptativo Institucional (Mismo estilo de la referencia) */}
          <div
            className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0"
            style={{
              padding: '12px 18px',
              backgroundColor: 'var(--surface-2, #273549)',
              borderTop: '1px solid var(--line, #334155)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={forzado ? () => logout() : handleClose}
              disabled={submitting}
              className="btn ghost"
              style={{
                padding: '7px 15px',
                borderRadius: '8px',
                backgroundColor: 'transparent',
                border: '1px solid var(--line, #334155)',
                color: 'var(--text-dim, #94a3b8)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {forzado ? 'Cerrar sesión' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={!isFormValid || submitting}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 18px',
                fontSize: '12.5px',
                fontWeight: 700,
                borderRadius: '8px',
                backgroundColor: isFormValid && !submitting ? '#84CC16' : '#84CC16',
                borderColor: isFormValid && !submitting ? '#84CC16' : '#84CC16',
                color: '#020617',
                cursor: isFormValid && !submitting ? 'pointer' : 'not-allowed',
                opacity: isFormValid && !submitting ? 1 : 0.45,
                boxShadow: isFormValid && !submitting ? '0 2px 10px rgba(132, 204, 22, 0.3)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Actualizando...</span>
                </>
              ) : (
                <>
                  <span>Actualizar Contraseña</span>
                  <span style={{ fontSize: '13px' }}>→</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
