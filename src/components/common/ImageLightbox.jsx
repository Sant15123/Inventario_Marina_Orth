import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import '../ItemImageField.css';

/**
 * Vista ampliada de la foto de un ítem. Se cierra con Esc, con la X o con clic fuera de la foto.
 */
export default function ImageLightbox({ src, alt = 'Foto del ítem', caption = '', onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!src) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
      }
    };
    // Captura: así Esc cierra solo la foto y no el modal que está debajo
    window.addEventListener('keydown', onKey, true);
    closeRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey, true);
  }, [src, onClose]);

  if (!src || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="siga-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={(e) => {
        e.stopPropagation();
        onClose?.();
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        ref={closeRef}
        type="button"
        className="siga-lightbox__close"
        aria-label="Cerrar foto"
        onClick={(e) => {
          e.stopPropagation();
          onClose?.();
        }}
      >
        <X size={22} />
      </button>
      <figure className="siga-lightbox__figure" onClick={(e) => e.stopPropagation()}>
        <img src={src} alt={alt} className="siga-lightbox__img" />
        {caption ? <figcaption className="siga-lightbox__caption">{caption}</figcaption> : null}
      </figure>
    </div>,
    document.body
  );
}
