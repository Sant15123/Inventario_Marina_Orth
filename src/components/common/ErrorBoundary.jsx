import React from 'react';
import {
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from 'lucide-react';

/**
 * ErrorBoundary global y por vista para SIGA-FMO.
 * Evita pantallas completamente en blanco ante excepciones inesperadas de renderizado
 * y ofrece recuperación alineada con la identidad visual institucional (Claro/Oscuro).
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      showDetails: false,
      copied: false,
    };
    this.copyTimer = null;
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error: error || new Error('Error inesperado de renderizado'),
      showDetails: false,
      copied: false,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[SIGA-FMO ErrorBoundary]', error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.clearCopyTimer();
      this.setState({ hasError: false, error: null, showDetails: false, copied: false });
    }
  }

  componentWillUnmount() {
    this.clearCopyTimer();
  }

  clearCopyTimer() {
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
  }

  handleReset = () => {
    this.clearCopyTimer();
    this.setState({ hasError: false, error: null, showDetails: false, copied: false });
    try {
      if (typeof this.props.onReset === 'function') {
        this.props.onReset();
      }
    } catch (resetErr) {
      console.error('[SIGA-FMO ErrorBoundary onReset]', resetErr);
    }
  };

  handleToggleDetails = () => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  handleCopyError = async () => {
    const errorMessage = String(this.state.error?.message || this.state.error || 'Error inesperado');
    const errorName = String(this.state.error?.name || '').trim();
    const detailText = errorName && !errorMessage.startsWith(errorName)
      ? `${errorName}: ${errorMessage}`
      : errorMessage;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(detailText);
      } else if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = detailText;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      this.clearCopyTimer();
      this.setState({ copied: true });
      this.copyTimer = setTimeout(() => {
        this.setState({ copied: false });
      }, 2000);
    } catch (copyErr) {
      console.warn('[SIGA-FMO ErrorBoundary] No se pudo copiar detalle:', copyErr);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const rawMessage = String(this.state.error?.message || '').trim();
    const rawName = String(this.state.error?.name || '').trim();
    const formattedDetail =
      rawMessage && rawName && !rawMessage.startsWith(rawName)
        ? `${rawName}: ${rawMessage}`
        : rawMessage || rawName || 'Se produjo una excepción inesperada al renderizar la interfaz.';

    const isExpanded = Boolean(this.state.showDetails || this.props.initialShowDetails);

    return (
      <div role="alert" translate="no" className="error-boundary-shell notranslate">
        <div className="error-boundary-card">
          <div className="error-boundary-accent" aria-hidden="true">
            <span className="error-boundary-accent-purple" />
            <span className="error-boundary-accent-lime" />
          </div>

          <div className="error-boundary-body">
            <div className="error-boundary-icon" aria-hidden="true">
              <AlertTriangle size={26} strokeWidth={2.2} />
            </div>

            <h2 className="error-boundary-title">
              Ocurrió un inconveniente al mostrar esta vista
            </h2>
            <p className="error-boundary-subtitle">
              Detectamos una excepción inesperada al renderizar la información. Tus datos están seguros; puedes recargar esta vista para continuar trabajando.
            </p>

            <div className="error-boundary-details-wrap">
              <button
                type="button"
                onClick={this.handleToggleDetails}
                aria-expanded={isExpanded}
                className="error-boundary-details-toggle"
              >
                <span>{isExpanded ? 'Ocultar detalle técnico' : 'Ver detalle técnico'}</span>
                {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {isExpanded && (
                <div className="error-boundary-details-box">
                  <div className="error-boundary-details-header">
                    <span className="error-boundary-details-label">DETALLE TÉCNICO</span>
                    <button
                      type="button"
                      onClick={this.handleCopyError}
                      className={`error-boundary-copy-btn${this.state.copied ? ' copied' : ''}`}
                      title="Copiar detalle técnico al portapapeles"
                    >
                      {this.state.copied ? (
                        <>
                          <Check size={13} strokeWidth={2.4} />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} strokeWidth={2.1} />
                          <span>Copiar detalle</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="error-boundary-details-code">{formattedDetail}</pre>
                </div>
              )}
            </div>

            <div className="error-boundary-actions">
              <button
                type="button"
                onClick={this.handleReset}
                className="error-boundary-btn-primary"
              >
                <RotateCcw size={16} strokeWidth={2.25} />
                <span>Recargar vista</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.location.reload();
                  }
                }}
                className="error-boundary-btn-secondary"
              >
                <RefreshCw size={15} strokeWidth={2.1} />
                <span>Recargar aplicación</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
