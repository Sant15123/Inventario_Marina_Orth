import React from 'react';
import { AlertTriangle, RefreshCw, ArrowLeft, X } from 'lucide-react';

/**
 * Construye el estado de resolución ante colisión de código (automático vs. manual personalizado).
 */
export function buildCollisionResolution({
  existingCode = '',
  nextAvailableCode = '',
  suggestedCode = '',
  userEdited = false,
}) {
  const cleanExisting = String(existingCode || '').trim();
  const cleanNext = String(nextAvailableCode || '').trim();
  const cleanSuggested = String(suggestedCode || '').trim();
  const isAutoSuggested =
    !userEdited ||
    (cleanSuggested !== '' && cleanExisting.toLowerCase() === cleanSuggested.toLowerCase());

  if (isAutoSuggested && cleanNext) {
    return {
      mode: 'auto_updated',
      shouldAutoApply: true,
      existingCode: cleanExisting,
      nextAvailableCode: cleanNext,
      toastTitle: 'Código actualizado automáticamente',
      toastMessage: `Otro usuario acaba de registrar ${cleanExisting} antes que tú. Actualizamos tu código a ${cleanNext}. Presiona Guardar nuevamente para completar el registro.`,
    };
  }

  return {
    mode: 'manual_conflict',
    shouldAutoApply: false,
    existingCode: cleanExisting,
    nextAvailableCode: cleanNext,
    toastTitle: 'Código ya registrado',
    toastMessage: cleanNext
      ? `El código ${cleanExisting} ya está asignado. Puedes usar el siguiente disponible (${cleanNext}) o editarlo en el Paso 1.`
      : `El código ${cleanExisting} ya está registrado en el inventario. Edítalo en el Paso 1 para continuar.`,
  };
}

/**
 * Banner contextual visible en cualquier paso del modal cuando otro usuario
 * registró antes el mismo código consecutivo o un código manual ya existe.
 */
export function CodeCollisionBanner({
  collision,
  currentStep = 1,
  onApplySuggested,
  onGoToStep1,
  onDismiss,
}) {
  if (!collision) return null;

  const { mode = 'auto_updated', existingCode = '', nextAvailableCode = '' } = collision;
  const isAutoUpdated = mode === 'auto_updated';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`code-collision-banner ${isAutoUpdated ? 'is-auto' : 'is-manual'}`}
    >
      <div className="code-collision-banner-icon" aria-hidden="true">
        {isAutoUpdated ? (
          <RefreshCw size={18} strokeWidth={2.3} />
        ) : (
          <AlertTriangle size={18} strokeWidth={2.3} />
        )}
      </div>

      <div className="code-collision-banner-content">
        <div className="code-collision-banner-title">
          {isAutoUpdated
            ? 'Código actualizado automáticamente'
            : 'El código ingresado ya existe'}
        </div>

        {isAutoUpdated ? (
          <p className="code-collision-banner-text">
            <span>Otro usuario acaba de registrar el código </span>
            <strong className="code-collision-chip is-old">{existingCode}</strong>
            <span> antes que tú. Actualizamos automáticamente tu código al siguiente disponible: </span>
            <strong className="code-collision-chip is-new">{nextAvailableCode}</strong>
            <span>. Presiona </span>
            <strong>Guardar</strong>
            <span> nuevamente para completar el registro.</span>
          </p>
        ) : (
          <p className="code-collision-banner-text">
            <span>El código personalizado </span>
            <strong className="code-collision-chip is-old">{existingCode}</strong>
            <span> ya está registrado en el inventario.</span>
            {nextAvailableCode ? (
              <>
                <span> Puedes usar el siguiente disponible (</span>
                <strong className="code-collision-chip is-new">{nextAvailableCode}</strong>
                <span>) o editarlo manualmente.</span>
              </>
            ) : (
              <span> Edita el código en el Paso 1 para continuar.</span>
            )}
          </p>
        )}

        {!isAutoUpdated && (onApplySuggested || (currentStep > 1 && onGoToStep1)) && (
          <div className="code-collision-banner-actions">
            {nextAvailableCode && typeof onApplySuggested === 'function' && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onApplySuggested(nextAvailableCode);
                }}
                className="code-collision-btn-apply"
              >
                <RefreshCw size={13} strokeWidth={2.3} />
                <span>{`Usar ${nextAvailableCode}`}</span>
              </button>
            )}
            {currentStep > 1 && typeof onGoToStep1 === 'function' && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onGoToStep1();
                }}
                className="code-collision-btn-step1"
              >
                <ArrowLeft size={13} strokeWidth={2.2} />
                <span>Editar en Paso 1</span>
              </button>
            )}
          </div>
        )}
      </div>

      {typeof onDismiss === 'function' && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDismiss();
          }}
          className="code-collision-banner-close"
          aria-label="Cerrar aviso de código"
          title="Cerrar aviso"
        >
          <X size={15} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}

export default CodeCollisionBanner;
