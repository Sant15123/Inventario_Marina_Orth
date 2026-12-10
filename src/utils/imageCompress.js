/**
 * Compresión de fotos en el navegador (SIGA-FMO)
 *
 * Reduce la foto de un ítem antes de subirla: la redimensiona para que su lado
 * mayor no supere `maxSize` px (conservando la proporción) y la exporta a WEBP.
 * Si el navegador no sabe generar WEBP, usa JPEG. No usa librerías externas.
 */

const TIPOS_ENTRADA_ACEPTADOS = /^image\/(jpeg|jpg|pjpeg|png|webp|gif|bmp|avif|heic|heif)$/i;

const crearErrorImagen = (mensaje, code = 'IMAGEN_INVALIDA') => {
  const err = new Error(mensaje);
  err.code = code;
  return err;
};

const cargarImagen = (file) => {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => cargarConElementoImg(file));
  }
  return cargarConElementoImg(file);
};

const cargarConElementoImg = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(crearErrorImagen('No se pudo leer la imagen. Puede estar dañada o en un formato que el navegador no reconoce.'));
    };
    img.src = url;
  });

const canvasABlob = (canvas, tipo, calidad) =>
  new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), tipo, calidad);
  });

const nombreBase = (nombre) =>
  String(nombre || 'foto')
    .replace(/\.[^.]+$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'foto';

/**
 * @param {File|Blob} file Foto elegida por el usuario
 * @param {{ maxSize?: number, quality?: number }} opciones
 * @returns {Promise<File>} Archivo WEBP (o JPEG) listo para subir
 */
export async function compressItemImage(file, { maxSize = 1000, quality = 0.82 } = {}) {
  if (!file || typeof file !== 'object' || typeof file.size !== 'number') {
    throw crearErrorImagen('No se seleccionó ninguna imagen.');
  }
  if (file.size === 0) {
    throw crearErrorImagen('El archivo seleccionado está vacío.');
  }
  const tipo = String(file.type || '').toLowerCase();
  if (tipo && !tipo.startsWith('image/')) {
    throw crearErrorImagen('El archivo seleccionado no es una imagen. Usa una foto JPG, PNG o WEBP.', 'TIPO_NO_PERMITIDO');
  }
  if (tipo && !TIPOS_ENTRADA_ACEPTADOS.test(tipo)) {
    throw crearErrorImagen('Formato de imagen no compatible. Usa una foto JPG, PNG o WEBP.', 'TIPO_NO_PERMITIDO');
  }
  if (file.size > 40 * 1024 * 1024) {
    throw crearErrorImagen('La foto es demasiado pesada (más de 40 MB). Elige una de menor tamaño.', 'DEMASIADO_GRANDE');
  }

  const imagen = await cargarImagen(file);
  const anchoOriginal = imagen.width || imagen.naturalWidth || 0;
  const altoOriginal = imagen.height || imagen.naturalHeight || 0;
  if (!anchoOriginal || !altoOriginal) {
    if (typeof imagen.close === 'function') imagen.close();
    throw crearErrorImagen('La imagen no tiene dimensiones válidas.');
  }

  const limite = Math.max(1, Number(maxSize) || 1000);
  const escala = Math.min(1, limite / Math.max(anchoOriginal, altoOriginal));
  const ancho = Math.max(1, Math.round(anchoOriginal * escala));
  const alto = Math.max(1, Math.round(altoOriginal * escala));

  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (typeof imagen.close === 'function') imagen.close();
    throw crearErrorImagen('El navegador no permite procesar imágenes en este momento.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  if (typeof imagen.close === 'function') imagen.close();

  const calidad = Math.min(1, Math.max(0.1, Number(quality) || 0.82));
  let blob = await canvasABlob(canvas, 'image/webp', calidad);
  let tipoSalida = 'image/webp';
  let extension = 'webp';

  // Algunos navegadores (Safari antiguo) ignoran WEBP y devuelven PNG: en ese caso usar JPEG
  if (!blob || blob.type !== 'image/webp') {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ancho, alto);
    blob = await canvasABlob(canvas, 'image/jpeg', calidad);
    tipoSalida = 'image/jpeg';
    extension = 'jpg';
  }

  canvas.width = 0;
  canvas.height = 0;

  if (!blob || blob.size === 0) {
    throw crearErrorImagen('No se pudo comprimir la imagen. Intenta con otra foto.');
  }

  return new File([blob], `${nombreBase(file.name)}.${extension}`, {
    type: tipoSalida,
    lastModified: Date.now(),
  });
}

export default compressItemImage;
