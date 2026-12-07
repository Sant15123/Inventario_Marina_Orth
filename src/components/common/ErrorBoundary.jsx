import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

/**
 * ErrorBoundary global y por vista para SIGA-FMO.
 * Evita pantallas completamente en blanco ante excepciones inesperadas de renderizado.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error: error || new Error('Error inesperado de renderizado'),
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[SIGA-FMO ErrorBoundary]', error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    try {
      if (typeof this.props.onReset === 'function') {
        this.props.onReset();
      }
    } catch (resetErr) {
      console.error('[SIGA-FMO ErrorBoundary onReset]', resetErr);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const errorMessage = String(this.state.error?.message || '').trim();

    return (
      <div
        role="alert"
        translate="no"
        className="min-h-[320px] w-full flex items-center justify-center p-6"
      >
        <div className="w-full max-w-lg rounded-2xl border border-[#7b2cbf]/25 bg-white dark:bg-[#131d2c] p-6 sm:p-7 shadow-lg text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-[#7b2cbf]/10 text-[#7b2cbf] dark:bg-[#7b2cbf]/25 dark:text-[#d8b4fe] flex items-center justify-center">
            <AlertTriangle size={24} />
          </div>
          <h2 className="text-lg font-extrabold text-[#013a52] dark:text-slate-100 mb-2">
            Ocurrió un inconveniente al mostrar esta vista
          </h2>
          <p className="text-sm text-[#6d6e71] dark:text-slate-300 leading-relaxed mb-4">
            Detectamos una excepción inesperada al renderizar la información. Tus datos están seguros; puedes recargar esta vista para continuar trabajando.
          </p>
          {errorMessage && (
            <div className="mb-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-left">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">
                Detalle técnico
              </span>
              <code className="block text-xs text-rose-700 dark:text-rose-300 break-words">
                {errorMessage}
              </code>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7b2cbf] hover:bg-[#6a24a8] text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              <RotateCcw size={16} />
              <span>Recargar vista</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.reload();
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#013a52] dark:text-slate-200 font-semibold text-sm transition-colors cursor-pointer"
            >
              <RefreshCw size={15} />
              <span>Recargar aplicación</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
