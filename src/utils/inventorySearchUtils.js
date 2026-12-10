/**
 * UTILITARIOS DE BÚSQUEDA Y CONTEO EN INVENTARIO (SIGA-FMO)
 * Funciones puras compartidas para garantizar consistencia entre las 5 pestañas
 * de Inventario (Equipos Tecnológicos, Electrónica, Consumibles, Papelería, Mobiliario).
 */

import { normalizeUbicacionEstante } from './ubicacionEstante';

export function normalizeSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function matchesLocationField(rawValue, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (rawValue === undefined || rawValue === null || rawValue === '') return false;
  const direct = normalizeSearchText(rawValue);
  const compactValue = normalizeSearchText(normalizeUbicacionEstante(rawValue));
  const compactTerm = normalizeSearchText(normalizeUbicacionEstante(normalizedTerm));
  return (
    direct.includes(normalizedTerm) ||
    compactValue.includes(normalizedTerm) ||
    (compactTerm !== '' && compactValue.includes(compactTerm))
  );
}

export function matchesEquipoSearch(u, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (!u || typeof u !== 'object') return false;
  return (
    normalizeSearchText(u.placa).includes(normalizedTerm) ||
    normalizeSearchText(u.code).includes(normalizedTerm) ||
    normalizeSearchText(u.parentItemId).includes(normalizedTerm) ||
    normalizeSearchText(u.id).includes(normalizedTerm) ||
    normalizeSearchText(u.nombre).includes(normalizedTerm) ||
    normalizeSearchText(u.parentName).includes(normalizedTerm) ||
    normalizeSearchText(u.modelo).includes(normalizedTerm) ||
    normalizeSearchText(u.model).includes(normalizedTerm) ||
    normalizeSearchText(u.serial).includes(normalizedTerm) ||
    normalizeSearchText(u.responsable).includes(normalizedTerm) ||
    normalizeSearchText(u.custodio).includes(normalizedTerm) ||
    matchesLocationField(u.ubicacion_estante, normalizedTerm) ||
    matchesLocationField(u.ubicacion, normalizedTerm) ||
    normalizeSearchText(u.sede).includes(normalizedTerm) ||
    normalizeSearchText(u.parentCategory).includes(normalizedTerm)
  );
}

export function matchesElectronicaSearch(e, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (!e || typeof e !== 'object') return false;
  return (
    normalizeSearchText(e.placa || e.id || e.code).includes(normalizedTerm) ||
    normalizeSearchText(e.nombre || e.material || e.name).includes(normalizedTerm) ||
    normalizeSearchText(e.subcategoria || e.categoria).includes(normalizedTerm) ||
    normalizeSearchText(e.marca).includes(normalizedTerm) ||
    normalizeSearchText(e.modelo).includes(normalizedTerm) ||
    normalizeSearchText(e.serial).includes(normalizedTerm) ||
    matchesLocationField(e.ubicacion || e.sede, normalizedTerm) ||
    normalizeSearchText(e.sede).includes(normalizedTerm) ||
    normalizeSearchText(e.area_asignada || e.area).includes(normalizedTerm) ||
    normalizeSearchText(e.responsable).includes(normalizedTerm)
  );
}

export function matchesConsumibleSearch(c, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (!c || typeof c !== 'object') return false;
  return (
    normalizeSearchText(c.id).includes(normalizedTerm) ||
    normalizeSearchText(c.material || c.name).includes(normalizedTerm) ||
    normalizeSearchText(c.categoria || c.category || c.subcategoria).includes(normalizedTerm) ||
    normalizeSearchText(c.ubicacion || c.location).includes(normalizedTerm) ||
    matchesLocationField(c.ubicacion_estante, normalizedTerm) ||
    normalizeSearchText(c.descripcion).includes(normalizedTerm)
  );
}

export function matchesPapeleriaSearch(p, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (!p || typeof p !== 'object') return false;
  return (
    normalizeSearchText(p.id).includes(normalizedTerm) ||
    normalizeSearchText(p.material || p.name).includes(normalizedTerm) ||
    normalizeSearchText(p.descripcion).includes(normalizedTerm) ||
    normalizeSearchText(p.condicion).includes(normalizedTerm) ||
    normalizeSearchText(p.ubicacion || p.location).includes(normalizedTerm) ||
    matchesLocationField(p.ubicacion_estante || p.caja, normalizedTerm) ||
    normalizeSearchText(p.area || p.area_asignada).includes(normalizedTerm)
  );
}

export function matchesMobiliarioSearch(m, normalizedTerm) {
  if (!normalizedTerm) return true;
  if (!m || typeof m !== 'object') return false;
  return (
    normalizeSearchText(m.placa || m.id || m.code).includes(normalizedTerm) ||
    normalizeSearchText(m.nombre || m.material || m.name).includes(normalizedTerm) ||
    normalizeSearchText(m.categoria).includes(normalizedTerm) ||
    normalizeSearchText(m.sede || m.ubicacion).includes(normalizedTerm) ||
    matchesLocationField(m.ubicacion_especifica || m.ubicacion_estante, normalizedTerm) ||
    normalizeSearchText(m.responsable).includes(normalizedTerm) ||
    normalizeSearchText(m.color).includes(normalizedTerm)
  );
}

/**
 * Calcula los contadores de las 5 pestañas de Inventario a partir de las listas
 * maestras completas y aplicando el mismo criterio de búsqueda global si hay término activo.
 */
export function computeTabCounts({
  rawEquiposUnits = [],
  rawElectronica = [],
  rawConsumibles = [],
  rawPapeleria = [],
  rawMobiliario = [],
  searchTerm = '',
}) {
  const safeEquipos = Array.isArray(rawEquiposUnits) ? rawEquiposUnits : [];
  const safeElectronica = Array.isArray(rawElectronica) ? rawElectronica : [];
  const safeConsumibles = Array.isArray(rawConsumibles) ? rawConsumibles : [];
  const safePapeleria = Array.isArray(rawPapeleria) ? rawPapeleria : [];
  const safeMobiliario = Array.isArray(rawMobiliario) ? rawMobiliario : [];

  const term = normalizeSearchText(searchTerm);
  if (!term) {
    return {
      equipos: safeEquipos.length,
      electronica: safeElectronica.length,
      consumibles: safeConsumibles.length,
      papeleria: safePapeleria.length,
      mobiliario: safeMobiliario.length,
    };
  }

  return {
    equipos: safeEquipos.filter((u) => matchesEquipoSearch(u, term)).length,
    electronica: safeElectronica.filter((e) => matchesElectronicaSearch(e, term)).length,
    consumibles: safeConsumibles.filter((c) => matchesConsumibleSearch(c, term)).length,
    papeleria: safePapeleria.filter((p) => matchesPapeleriaSearch(p, term)).length,
    mobiliario: safeMobiliario.filter((m) => matchesMobiliarioSearch(m, term)).length,
  };
}
