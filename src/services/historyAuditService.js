/**
 * SERVICIO OFICIAL DE AUDITORÍA E HISTORIAL (SIGA-FMO)
 * Fundación Marina Orth - Bitácora Institucional de Trazabilidad
 *
 * Registra automáticamente eventos y movimientos en la tabla 'historial_movimientos'
 * de Supabase con compatibilidad de columnas cruzadas y notificación Realtime.
 */
import { supabase } from './supabase';
import {
  buildChangeSummary,
  resolveCurrentUserAuditoria,
  isGenericResponsable,
  isCustodioPreservedType,
  CAMPOS_CONFIG_ACTIVOS,
  CAMPOS_CONFIG_ELECTRONICA,
  CAMPOS_CONFIG_CONSUMIBLES,
  CAMPOS_CONFIG_MOBILIARIO,
} from '../utils/auditSummaryUtils';

export {
  buildChangeSummary,
  resolveCurrentUserAuditoria,
  isGenericResponsable,
  isCustodioPreservedType,
  CAMPOS_CONFIG_ACTIVOS,
  CAMPOS_CONFIG_ELECTRONICA,
  CAMPOS_CONFIG_CONSUMIBLES,
  CAMPOS_CONFIG_MOBILIARIO,
};

/**
 * Registra una acción de auditoría en Supabase.
 * Resuelve automáticamente el nombre real del usuario autenticado cuando
 * `responsable` se omite o es genérico, preservando siempre el custodio/receptor
 * en préstamos, devoluciones y entregas.
 *
 * @param {Object} params
 * @param {string} params.tipo - Categoría / acción (ej. 'Ingreso', 'Actualización', 'Baja', 'Préstamo')
 * @param {string} params.elemento - Nombre legible del elemento o entidad afectada
 * @param {string} [params.id_referencia] - Código corto, placa, radicado o documento
 * @param {number} [params.cantidad=1] - Cantidad de unidades involucradas
 * @param {string} [params.responsable] - Nombre del custodio (en préstamos/entregas) o ejecutor
 * @param {string} [params.documento_responsable] - Documento del ejecutor
 * @param {boolean} [params.preserveResponsable=false] - Si true, conserva `responsable` explícito aunque coincida con fallback
 * @param {string} [params.sede='Medellín'] - Sede institucional
 * @param {string} [params.motivo] - Detalle descriptivo legible del evento
 * @param {string} [params.detalles] - Detalle alternativo
 * @param {string} [params.fecha] - Timestamp ISO
 * @returns {Promise<Object>} Registro formateado
 */
export async function registrarAuditoria({
  tipo,
  elemento,
  id_referencia,
  cantidad = 1,
  responsable = '',
  documento_responsable = null,
  preserveResponsable = false,
  sede = 'Medellín',
  motivo = '',
  detalles = '',
  fecha = new Date().toISOString(),
}) {
  const finalMotivo = (motivo || detalles || 'Acción registrada en SIGA-FMO').trim();
  const finalElemento = (elemento || 'Registro institucional').trim();
  const finalRef = id_referencia ? String(id_referencia).trim() : null;

  const sessionUser = resolveCurrentUserAuditoria();
  const providedResp = responsable ? String(responsable).trim() : '';
  const keepCustodio = Boolean(
    (preserveResponsable || isCustodioPreservedType(tipo)) && providedResp
  );

  let finalResponsable;
  let finalDocumento;

  if (keepCustodio) {
    finalResponsable = providedResp;
    finalDocumento = documento_responsable ? String(documento_responsable).trim() : null;
  } else if (providedResp && !isGenericResponsable(providedResp)) {
    finalResponsable = providedResp;
    finalDocumento = documento_responsable
      ? String(documento_responsable).trim()
      : sessionUser.documento;
  } else {
    finalResponsable = sessionUser.nombre;
    finalDocumento = documento_responsable
      ? String(documento_responsable).trim()
      : sessionUser.documento;
  }

  const payload = {
    tipo: tipo || 'Movimiento',
    elemento: finalElemento,
    elemento_nombre: finalElemento,
    id_referencia: finalRef,
    placa_o_id: finalRef,
    cantidad: Number(cantidad) || 1,
    responsable: finalResponsable,
    documento_responsable: finalDocumento,
    sede: sede || 'Medellín',
    motivo: finalMotivo,
    detalles: finalMotivo,
    fecha: fecha || new Date().toISOString(),
  };

  try {
    if (supabase) {
      const { error } = await supabase
        .from('historial_movimientos')
        .insert([payload])
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST204' && String(error.message || '').includes('id_referencia')) {
          const retryPayload = { ...payload, codigo: payload.id_referencia };
          delete retryPayload.id_referencia;
          const { error: retryErr } = await supabase
            .from('historial_movimientos')
            .insert([retryPayload]);
          if (retryErr) {
            console.warn(
              `Aviso reintento insert en historial_movimientos Supabase: ${retryErr.message}`
            );
          }
        } else {
          console.warn(
            `Aviso insert en historial_movimientos Supabase: ${error.message}${error.details ? ` | Detalles: ${error.details}` : ''}${error.hint ? ` | Pista: ${error.hint}` : ''}`
          );
        }
      }
    }
  } catch (err) {
    console.warn('Excepción en registrarAuditoria Supabase:', err.message);
  }

  // Notificar al frontend para sincronización reactiva inmediata
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('siga:historial_nuevo', { detail: payload }));
  }

  return payload;
}

export default {
  registrarAuditoria,
  buildChangeSummary,
  resolveCurrentUserAuditoria,
  isGenericResponsable,
  isCustodioPreservedType,
  CAMPOS_CONFIG_ACTIVOS,
  CAMPOS_CONFIG_ELECTRONICA,
  CAMPOS_CONFIG_CONSUMIBLES,
  CAMPOS_CONFIG_MOBILIARIO,
};
