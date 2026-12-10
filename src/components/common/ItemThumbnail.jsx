import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import ImageLightbox from './ImageLightbox';
import '../ItemImageField.css';

/**
 * Miniatura 40×40 de la foto de un ítem para las tablas de inventario.
 * Clic → vista ampliada. Sin foto → marcador discreto.
 */
export default function ItemThumbnail({ src, alt = 'Foto del ítem', caption = '' }) {
  const [abierta, setAbierta] = useState(false);
  const [rota, setRota] = useState(false);
  const url = typeof src === 'string' && src.trim() && !rota ? src.trim() : null;

  if (!url) {
    return (
      <span className="siga-thumb siga-thumb--empty" title="Sin foto" aria-hidden="true">
        <ImageOff size={15} strokeWidth={1.8} />
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        className="siga-thumb"
        title="Ver foto ampliada"
        aria-label={`Ver foto de ${alt}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setAbierta(true);
        }}
      >
        <img src={url} alt={alt} loading="lazy" decoding="async" onError={() => setRota(true)} />
      </button>
      {abierta && (
        <ImageLightbox src={url} alt={alt} caption={caption || alt} onClose={() => setAbierta(false)} />
      )}
    </>
  );
}
