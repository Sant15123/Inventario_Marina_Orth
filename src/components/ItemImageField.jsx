import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, Loader2, ZoomIn } from 'lucide-react';
import { compressItemImage } from '../utils/imageCompress';
import ImageLightbox from './common/ImageLightbox';
import './ItemImageField.css';

const TAMANO_MAXIMO = 5 * 1024 * 1024;

const extraerImagenDeLista = (items) => {
  if (!items) return null;
  for (const it of Array.from(items)) {
    if (it.kind === 'file' && String(it.type || '').startsWith('image/')) {
      return it.getAsFile();
    }
  }
  return null;
};

const esCampoDeTexto = (el) =>
  Boolean(el) && (el.tagName === 'TEXTAREA' || el.isContentEditable);

/**
 * Campo reutilizable para la foto principal de un ítem (5 módulos de inventario).
 *
 * `value` es el estado creado con crearEstadoImagen(url) de services/itemImageService:
 *   { originalUrl, url, file }
 * La foto nueva se guarda solo en memoria (file); se sube al pulsar Guardar.
 * Si el usuario cancela el modal, no se sube nada.
 */
export default function ItemImageField({
  value,
  onChange,
  disabled = false,
  label = 'Foto principal',
  hint = 'Opcional · una foto clara del ítem ayuda a reconocerlo en bodega',
  itemName = '',
}) {
  const inputRef = useRef(null);
  const zonaRef = useRef(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [arrastrando, setArrastrando] = useState(false);
  const [vistaLocal, setVistaLocal] = useState(null);
  const [ampliada, setAmpliada] = useState(false);

  const estado = value || { originalUrl: null, url: null, file: null };
  const file = estado.file || null;

  // Vista previa local del archivo pendiente; se libera al cambiarlo o al desmontar
  useEffect(() => {
    if (!file) {
      setVistaLocal(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setVistaLocal(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const vista = file ? vistaLocal : estado.url;
  const tieneFoto = Boolean(file || estado.url);

  const procesarArchivo = async (archivo) => {
    if (!archivo || disabled || procesando) return;
    setError('');
    setProcesando(true);
    try {
      const comprimido = await compressItemImage(archivo, { maxSize: 1000, quality: 0.82 });
      if (comprimido.size > TAMANO_MAXIMO) {
        throw new Error('La foto sigue superando 5 MB después de optimizarla. Elige otra imagen.');
      }
      onChange?.({ ...estado, file: comprimido });
    } catch (err) {
      setError(err?.message || 'No se pudo procesar la imagen.');
    } finally {
      setProcesando(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const abrirSelector = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!disabled && !procesando) inputRef.current?.click();
  };

  const quitarFoto = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setError('');
    onChange?.({ ...estado, file: null, url: null });
  };

  // Pegar desde el portapapeles (Ctrl + V) mientras el modal está abierto
  useEffect(() => {
    if (disabled) return undefined;
    const onPaste = (e) => {
      const imagen = extraerImagenDeLista(e.clipboardData?.items);
      if (!imagen) return;
      const dentroDeZona = zonaRef.current && zonaRef.current.contains(e.target);
      if (!dentroDeZona && esCampoDeTexto(e.target)) return;
      e.preventDefault();
      procesarArchivo(imagen);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  });

  const onDragOver = (e) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    if (!arrastrando) setArrastrando(true);
  };
  const onDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (zonaRef.current && !zonaRef.current.contains(e.relatedTarget)) setArrastrando(false);
  };
  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setArrastrando(false);
    if (disabled) return;
    const archivo = Array.from(e.dataTransfer?.files || []).find((f) => String(f.type || '').startsWith('image/'))
      || e.dataTransfer?.files?.[0];
    if (archivo) procesarArchivo(archivo);
  };

  return (
    <div className={`siga-img-field${disabled ? ' is-disabled' : ''}`}>
      <div className="siga-img-field__head">
        <span className="siga-img-field__label">{label}</span>
        {hint ? <span className="siga-img-field__hint">{hint}</span> : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        tabIndex={-1}
        onChange={(e) => procesarArchivo(e.target.files?.[0])}
      />

      {tieneFoto ? (
        <div
          ref={zonaRef}
          className={`siga-img-field__preview${arrastrando ? ' is-drag' : ''}`}
          onDragOver={onDragOver}
          onDragEnter={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          <button
            type="button"
            className="siga-img-field__frame"
            title="Ver foto ampliada"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (vista) setAmpliada(true);
            }}
          >
            {vista ? <img src={vista} alt={itemName ? `Foto de ${itemName}` : 'Foto del ítem'} /> : null}
            <span className="siga-img-field__zoom" aria-hidden="true"><ZoomIn size={14} /></span>
            {procesando && (
              <span className="siga-img-field__busy"><Loader2 size={18} className="siga-spin" /> Optimizando…</span>
            )}
          </button>
          <div className="siga-img-field__side">
            {file ? (
              <span className="siga-img-field__badge">Se subirá al guardar · {Math.max(1, Math.round(file.size / 1024))} KB</span>
            ) : (
              <span className="siga-img-field__badge is-saved">Foto guardada</span>
            )}
            <div className="siga-img-field__actions">
              <button type="button" className="siga-img-btn" onClick={abrirSelector} disabled={disabled || procesando}>
                <RefreshCw size={14} /> Cambiar
              </button>
              <button type="button" className="siga-img-btn is-danger" onClick={quitarFoto} disabled={disabled || procesando}>
                <Trash2 size={14} /> Quitar
              </button>
            </div>
            <span className="siga-img-field__tip">También puedes arrastrar o pegar (Ctrl + V) otra foto aquí.</span>
          </div>
        </div>
      ) : (
        <div
          ref={zonaRef}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label="Agregar foto del ítem"
          aria-disabled={disabled}
          className={`siga-img-field__drop${arrastrando ? ' is-drag' : ''}`}
          onClick={abrirSelector}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              abrirSelector(e);
            }
          }}
          onDragOver={onDragOver}
          onDragEnter={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
        >
          {procesando ? (
            <Loader2 size={22} className="siga-spin siga-img-field__icon" />
          ) : (
            <ImagePlus size={22} className="siga-img-field__icon" />
          )}
          <div className="siga-img-field__texts">
            <strong>{procesando ? 'Optimizando foto…' : 'Agregar foto'}</strong>
            <span>Clic para elegir o tomar una foto, arrástrala aquí o pégala con Ctrl + V</span>
            <small>JPG, PNG o WEBP · se optimiza automáticamente</small>
          </div>
        </div>
      )}

      {error ? <p className="siga-img-field__error" role="alert">{error}</p> : null}

      {ampliada && vista && (
        <ImageLightbox
          src={vista}
          alt={itemName ? `Foto de ${itemName}` : 'Foto del ítem'}
          caption={itemName}
          onClose={() => setAmpliada(false)}
        />
      )}
    </div>
  );
}
