/**
 * Foto principal de los ítems de inventario (SIGA-FMO)
 *
 * Flujo "anti-basura":
 * 1. ItemImageField guarda la foto comprimida solo en memoria (estado local).
 * 2. Al pulsar Guardar, prepararImagenParaGuardar() la sube al backend y devuelve la URL.
 * 3. Si el guardado falla, descartarImagenSubida() borra la foto recién subida.
 *    Si funciona, el backend borra la foto anterior del bucket.
 * Si el usuario cancela el modal, nunca se llega al paso 2 y no se sube nada.
 */
import { API_BASE, getAuthToken } from './inventoryApi';
import { validateActiveSession, forceLogout, recordActivity } from './sessionManager';

export const MODULO_IMAGEN = {
  activos: 'activos',
  electronica: 'equipos_electronica',
  consumibles: 'consumibles',
  papeleria: 'papeleria',
  mobiliario: 'mobiliario',
};

/** Estado inicial del campo de foto para un ítem (url = foto ya guardada, o null). */
export function crearEstadoImagen(url = null) {
  const limpia = typeof url === 'string' && url.trim() ? url.trim() : null;
  return { originalUrl: limpia, url: limpia, file: null };
}

/** true si el usuario eligió una foto nueva o quitó la que había. */
export function imagenCambio(estado) {
  if (!estado) return false;
  return Boolean(estado.file) || (estado.url || null) !== (estado.originalUrl || null);
}

const asegurarSesion = () => {
  const check = validateActiveSession();
  if (!check.isValid) {
    forceLogout(check.message);
    const err = new Error('Tu sesión caducó. Inicia sesión nuevamente para guardar la foto.');
    err.status = 401;
    throw err;
  }
  recordActivity(false);
};

const leerRespuesta = async (res) => {
  const json = await res.json().catch(() => null);
  if (res.status === 401) {
    forceLogout('Tu sesión ha expirado o el token es inválido. Inicia sesión nuevamente para continuar.');
  }
  if (!res.ok) {
    const err = new Error(json?.message || json?.error || `Error HTTP ${res.status} con la foto del ítem.`);
    err.status = res.status;
    throw err;
  }
  return json;
};

/** Sube una foto (ya comprimida) y devuelve { url, path }. */
export async function uploadItemImage(file, { modulo, codigo } = {}) {
  if (!file) throw new Error('No hay ninguna foto para subir.');
  asegurarSesion();
  const token = getAuthToken();
  const form = new FormData();
  form.append('file', file, file.name || 'foto.webp');
  form.append('modulo', modulo || '');
  form.append('codigo', codigo || 'item');

  const res = await fetch(`${API_BASE}/inventario/imagen`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
    cache: 'no-store',
  });
  const json = await leerRespuesta(res);
  if (!json?.url) throw new Error('El servidor no devolvió la dirección de la foto.');
  return { url: json.url, path: json.path };
}

/** Borra una foto del bucket. Nunca lanza error (devuelve true/false). */
export async function deleteItemImage(urlOrPath) {
  if (!urlOrPath) return false;
  try {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/inventario/imagen`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(/^https?:\/\//i.test(urlOrPath) ? { url: urlOrPath } : { path: urlOrPath }),
      cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    return Boolean(res.ok && json?.success);
  } catch (err) {
    console.warn('Aviso: no se pudo borrar la foto del ítem:', err?.message);
    return false;
  }
}

/**
 * Se llama justo antes de guardar el ítem. Sube la foto pendiente (si la hay)
 * y devuelve lo que debe ir en el payload.
 * @returns {Promise<{ cambio: boolean, imagenUrl: string|null, subida: string|null }>}
 */
export async function prepararImagenParaGuardar(estado, { modulo, codigo } = {}) {
  if (!estado) return { cambio: false, imagenUrl: null, subida: null };
  if (estado.file) {
    const { url } = await uploadItemImage(estado.file, { modulo, codigo });
    return { cambio: true, imagenUrl: url, subida: url };
  }
  const imagenUrl = estado.url || null;
  return { cambio: imagenUrl !== (estado.originalUrl || null), imagenUrl, subida: null };
}

/**
 * Se llama cuando guardar el ítem FALLÓ: borra la foto que se acababa de subir
 * para no dejar archivos huérfanos en el bucket.
 * (Cuando el guardado funciona no hay nada que hacer aquí: el backend borra
 * la foto anterior solo después de confirmar el cambio en la base de datos.)
 */
export async function descartarImagenSubida(preparada) {
  if (preparada?.subida) {
    await deleteItemImage(preparada.subida);
  }
}
