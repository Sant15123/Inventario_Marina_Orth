/**
 * Filtro por Área asignada / Programa FMO en Inventario (SIGA-FMO).
 *
 * El área de cada ítem se toma igual que el distintivo que muestra la tabla
 * (resolveProgramaFMOLabel), así "Robotica", "robótica " y "ROB" quedan agrupados
 * en una sola opción "Robótica" y el filtro coincide con lo que se ve.
 */
import { resolveProgramaFMOLabel, stripAccentsLower } from './programaFmoUtils';

/** Valor de la opción "Sin área asignada" */
export const SIN_AREA = '__sin_area__';

const CAMPOS_AREA = ['area_asignada', 'area', 'programa', 'programa_fmo', 'area_proceso'];
const VALORES_VACIOS = new Set(['', 'sin asignar', 'sin area', 'n/a', 'na', '-', '—', 'null', 'undefined']);

/** ¿El ítem tiene un área guardada? (si no, la tabla le muestra el área por defecto de su módulo) */
export function tieneAreaGuardada(item) {
  if (!item || typeof item !== 'object') return false;
  if (typeof item.areaExplicita === 'boolean') return item.areaExplicita;
  return CAMPOS_AREA.some((campo) => !VALORES_VACIOS.has(stripAccentsLower(item[campo])));
}

/** Área que muestra la tabla para el ítem (módulos: activos, equipos_electronica, consumibles, papeleria, mobiliario) */
export function etiquetaAreaItem(item, modulo) {
  if (!item || typeof item !== 'object') return '';
  if (modulo === 'mobiliario') {
    // Mobiliario guarda el área en area_proceso
    return resolveProgramaFMOLabel({ ...item, programa: item.programa ?? item.area_proceso }, 'mobiliario');
  }
  return resolveProgramaFMOLabel(item, modulo);
}

/** ¿El ítem cumple con las áreas seleccionadas? (unión: basta con una) */
export function cumpleFiltroArea(item, modulo, seleccion = []) {
  if (!Array.isArray(seleccion) || seleccion.length === 0) return true;
  if (seleccion.includes(SIN_AREA) && !tieneAreaGuardada(item)) return true;
  return seleccion.includes(etiquetaAreaItem(item, modulo));
}

export function filtrarPorAreas(lista, modulo, seleccion = []) {
  const safe = Array.isArray(lista) ? lista : [];
  if (!Array.isArray(seleccion) || seleccion.length === 0) return safe;
  return safe.filter((item) => cumpleFiltroArea(item, modulo, seleccion));
}

/**
 * Opciones del desplegable.
 * - catalogo: todos los ítems de la pestaña (define qué áreas aparecen)
 * - conFiltros: ítems con los demás filtros aplicados (define el contador de cada área)
 * - seleccion: áreas marcadas (siempre aparecen, aunque ya no tengan ítems)
 */
export function opcionesFiltroArea(catalogo, conFiltros, modulo, seleccion = []) {
  const conteo = new Map();
  let sinArea = 0;
  (Array.isArray(conFiltros) ? conFiltros : []).forEach((item) => {
    const etiqueta = etiquetaAreaItem(item, modulo);
    if (etiqueta) conteo.set(etiqueta, (conteo.get(etiqueta) || 0) + 1);
    if (!tieneAreaGuardada(item)) sinArea += 1;
  });

  const etiquetas = new Set();
  let haySinAreaEnCatalogo = false;
  (Array.isArray(catalogo) ? catalogo : []).forEach((item) => {
    const etiqueta = etiquetaAreaItem(item, modulo);
    if (etiqueta) etiquetas.add(etiqueta);
    if (!tieneAreaGuardada(item)) haySinAreaEnCatalogo = true;
  });
  (Array.isArray(seleccion) ? seleccion : []).forEach((valor) => {
    if (valor && valor !== SIN_AREA) etiquetas.add(valor);
  });

  const opciones = [...etiquetas]
    .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
    .map((etiqueta) => ({ value: etiqueta, label: etiqueta, count: conteo.get(etiqueta) || 0 }));

  return {
    opciones,
    sinArea: haySinAreaEnCatalogo || (seleccion || []).includes(SIN_AREA) ? sinArea : null,
  };
}
