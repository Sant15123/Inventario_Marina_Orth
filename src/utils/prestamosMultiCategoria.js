/**
 * Dominio puro para operaciones multi-categoría en Préstamos y Entregas (SIGA-FMO).
 * Permite combinar Equipos Tecnológicos, Equipos de Electrónica, Consumibles de Robótica,
 * Papelería y Mobiliario dentro de una sola operación sin dependencias de DOM ni red.
 */

export const CATEGORIAS_OPERACION = Object.freeze([
  Object.freeze({
    key: 'equipos',
    label: 'Equipos Tecnológicos',
    shortLabel: 'Tecnológico',
    badgeLabel: 'Tecnológico',
    modoSeleccion: 'placas',
    tipoOperacion: 'prestamo',
    color: '#00ABCC',
  }),
  Object.freeze({
    key: 'electronica',
    label: 'Equipos de Electrónica',
    shortLabel: 'Electrónica',
    badgeLabel: 'Electrónica',
    modoSeleccion: 'cantidad',
    tipoOperacion: 'prestamo',
    color: '#103B56',
  }),
  Object.freeze({
    key: 'consumibles',
    label: 'Consumibles de Robótica',
    shortLabel: 'Consumibles',
    badgeLabel: 'Consumibles',
    modoSeleccion: 'cantidad',
    tipoOperacion: 'entrega',
    color: '#65A30D',
  }),
  Object.freeze({
    key: 'papeleria',
    label: 'Papelería',
    shortLabel: 'Papelería',
    badgeLabel: 'Papelería',
    modoSeleccion: 'cantidad',
    tipoOperacion: 'entrega',
    color: '#73479C',
  }),
  Object.freeze({
    key: 'mobiliario',
    label: 'Mobiliario',
    shortLabel: 'Mobiliario',
    badgeLabel: 'Mobiliario',
    modoSeleccion: 'cantidad',
    tipoOperacion: 'prestamo',
    color: '#D97706',
  }),
]);

export const CATEGORIA_MAP = Object.freeze(
  CATEGORIAS_OPERACION.reduce((acc, cat) => {
    acc[cat.key] = cat;
    return acc;
  }, {})
);

export const TODAS_LAS_CATEGORIAS = Object.freeze(CATEGORIAS_OPERACION.map((c) => c.key));

const esFilaPapeleria = (item) => {
  if (!item || typeof item !== 'object') return false;
  const cat = String(item.categoria || item.category || '').trim().toLowerCase();
  const subtipo = String(item.subtipo || item.tipo_inventario || '').trim().toLowerCase();
  const idStr = String(item.id || '').trim().toLowerCase();
  return cat === 'papelería' || cat === 'papeleria' || subtipo === 'papeleria' || idStr.startsWith('pape');
};

const esActivoPrestamo = (p) => {
  if (!p || typeof p !== 'object') return false;
  const est = String(p.estado || p.status || 'Activo').toLowerCase().trim();
  if (['devuelto', 'cerrado', 'cancelado', 'anulado'].includes(est)) return false;
  if (p.returnedDate || p.fecha_devolucion_real) return false;
  return (p.type ? String(p.type).toLowerCase() === 'prestamo' : true);
};

const getEquipoAvailableUnits = (item) => {
  if (!item) return 0;
  if (item.itemType === 'electronica' && Number.isFinite(Number(item.disponible))) {
    return Math.max(0, Number(item.disponible));
  }
  if (Array.isArray(item.units) && item.units.length > 0) {
    return item.units.filter((u) => String(u?.status || '').toLowerCase().trim() === 'disponible').length;
  }
  const q = Number(item.disponible ?? item.quantity ?? 0);
  return Number.isFinite(q) ? Math.max(0, q) : 0;
};

/**
 * Construye un catálogo unificado con las 5 categorías disponibles para préstamos/entregas.
 */
export function buildMultiCategoryCatalog({
  items = [],
  papeleriaItems = [],
  mobiliarioItems = [],
  activeLoans = [],
} = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const safePapeleria = Array.isArray(papeleriaItems) ? papeleriaItems : [];
  const safeMobiliario = Array.isArray(mobiliarioItems) ? mobiliarioItems : [];
  const safeLoans = Array.isArray(activeLoans) ? activeLoans : [];

  // Contar unidades actualmente prestadas por placa para descontar en mobiliario heredado
  const prestadasPorPlaca = new Map();
  for (const p of safeLoans) {
    if (!esActivoPrestamo(p)) continue;
    const codes = Array.isArray(p.unitCodes) && p.unitCodes.length > 0
      ? p.unitCodes
      : [p.placa_activo || p.itemId || p.placa].filter(Boolean);
    for (const c of codes) {
      const clave = String(c || '').toUpperCase().trim();
      if (!clave) continue;
      prestadasPorPlaca.set(clave, (prestadasPorPlaca.get(clave) || 0) + Math.max(1, Number(p.cantidad ?? p.qty) || 1));
    }
  }

  const catalog = [];

  // 1. Equipos Tecnológicos (itemType === 'equipo', excluyendo Mobiliario)
  for (const it of safeItems) {
    if (!it || typeof it !== 'object') continue;
    if (it.itemType !== 'equipo') continue;
    const catLower = String(it.categoria || it.category || '').trim().toLowerCase();
    if (catLower === 'mobiliario') continue;

    const units = Array.isArray(it.units) ? it.units : [];
    const disp = getEquipoAvailableUnits(it);
    const code = it.placa || (units.length === 1 ? (units[0]?.placa || units[0]?.code || '') : '');
    const nombre = it.name || it.nombre || 'Equipo Tecnológico';
    const marca = String(it.marca || '').trim();

    catalog.push({
      id: it.id,
      rawId: String(it.dbId || it.id || code),
      code,
      placa: it.placa || code,
      nombre,
      marca,
      modelo: String(it.modelo || '').trim(),
      serial: String(it.serial || '').trim(),
      ubicacion: it.ubicacion || it.location || '',
      ubicacion_estante: it.ubicacion_estante || '',
      sede: it.sede || 'Medellín',
      unit: 'ud.',
      categoriaKey: 'equipos',
      tipoOperacion: 'prestamo',
      modoSeleccion: 'placas',
      disponible: disp,
      totalUnidades: units.length || disp,
      units,
      searchText: [
        code,
        nombre,
        marca,
        it.modelo,
        it.category,
        it.categoria,
        it.serial,
        it.ubicacion_estante,
        ...units.flatMap((u) => [u?.placa, u?.code, u?.serial, u?.ubicacion_estante]),
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  // 2. Equipos de Electrónica
  for (const it of safeItems) {
    if (!it || typeof it !== 'object' || it.itemType !== 'electronica') continue;
    const units = Array.isArray(it.units) ? it.units : [];
    const disp = getEquipoAvailableUnits(it);
    const code = it.placa || (units.length === 1 ? (units[0]?.placa || units[0]?.code || '') : '');
    const nombre = it.name || it.nombre || 'Equipo de Electrónica';
    const marca = String(it.marca || '').trim();

    catalog.push({
      id: it.id,
      rawId: String(it.dbId || code || it.id),
      code,
      placa: code,
      nombre,
      marca,
      modelo: String(it.modelo || '').trim(),
      serial: String(it.serial || '').trim(),
      ubicacion: it.ubicacion || it.location || '',
      ubicacion_estante: it.ubicacion_estante || '',
      sede: it.sede || 'Medellín',
      unit: 'ud.',
      categoriaKey: 'electronica',
      tipoOperacion: 'prestamo',
      modoSeleccion: 'cantidad',
      disponible: disp,
      totalUnidades: Number(it.totalUnidades ?? it.quantity ?? disp) || disp,
      units,
      searchText: [
        code,
        nombre,
        marca,
        it.modelo,
        it.subcategoria,
        it.categoria,
        it.serial,
        it.ubicacion_estante,
        ...units.flatMap((u) => [u?.placa, u?.code, u?.serial]),
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  // 3. Consumibles de Robótica (excluyendo papelería)
  for (const it of safeItems) {
    if (!it || typeof it !== 'object' || it.itemType !== 'consumible') continue;
    if (esFilaPapeleria(it)) continue;
    const rawId = String(it.id || '').trim();
    if (!rawId) continue;
    const disp = Math.max(0, Number(it.disponible ?? it.quantity ?? 0) || 0);
    const nombre = it.material || it.name || 'Consumible';

    catalog.push({
      id: `cons:${rawId}`,
      rawId,
      code: rawId,
      placa: rawId,
      nombre,
      marca: '',
      modelo: '',
      serial: '',
      ubicacion: it.ubicacion || it.location || 'Oficina FMO',
      ubicacion_estante: it.ubicacion_estante || '',
      sede: it.sede || 'Medellín',
      unit: it.unit || 'und',
      categoriaKey: 'consumibles',
      tipoOperacion: 'entrega',
      modoSeleccion: 'cantidad',
      disponible: disp,
      totalUnidades: disp,
      units: [],
      searchText: [
        rawId,
        nombre,
        it.categoria,
        it.category,
        it.subcategoria,
        it.ubicacion,
        it.ubicacion_estante,
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  // 4. Papelería (papeleriaItems + filas heredadas en items, deduplicadas por rawId)
  const papeSeen = new Set();
  const papeSources = [
    ...safePapeleria,
    ...safeItems.filter((it) => it?.itemType === 'consumible' && esFilaPapeleria(it)),
  ];
  for (const p of papeSources) {
    if (!p || typeof p !== 'object') continue;
    const rawId = String(p.id || p.codigo || '').trim();
    if (!rawId) continue;
    const dedupeKey = rawId.toLowerCase();
    if (papeSeen.has(dedupeKey)) continue;
    papeSeen.add(dedupeKey);

    const disp = Math.max(0, Number(p.disponible ?? p.quantity ?? 0) || 0);
    const nombre = p.material || p.name || p.nombre || 'Insumo de Papelería';

    catalog.push({
      id: `pap:${rawId}`,
      rawId,
      code: rawId,
      placa: rawId,
      nombre,
      marca: '',
      modelo: '',
      serial: '',
      ubicacion: p.ubicacion || p.location || 'Oficina FMO',
      ubicacion_estante: p.ubicacion_estante || p.caja || '',
      sede: p.sede || 'Medellín',
      unit: p.unit || 'und',
      categoriaKey: 'papeleria',
      tipoOperacion: 'entrega',
      modoSeleccion: 'cantidad',
      disponible: disp,
      totalUnidades: disp,
      units: [],
      searchText: [
        rawId,
        nombre,
        p.categoria,
        p.ubicacion,
        p.ubicacion_estante,
        p.caja,
        p.condicion,
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  // 5. Mobiliario
  const mobSeen = new Set();
  const mobSources = [
    ...safeMobiliario,
    ...safeItems.filter(
      (it) => it && String(it.categoria || it.category || '').trim().toLowerCase() === 'mobiliario'
    ),
  ];
  for (const m of mobSources) {
    if (!m || typeof m !== 'object') continue;
    const placa = String(m.placa || m.codigo || m.id || '').trim();
    if (!placa) continue;
    const dedupeKey = placa.toLowerCase();
    if (mobSeen.has(dedupeKey)) continue;
    mobSeen.add(dedupeKey);

    const estadoLower = String(m.estado_conservacion || m.estado || '').toLowerCase();
    const fueraDeServicio = /baja|dañ|malo|inserv/.test(estadoLower);
    const totalUnidades = Math.max(0, Number(m.cantidad ?? m.quantity ?? 1) || 0);
    const prestadas = prestadasPorPlaca.get(placa.toUpperCase()) || 0;
    const disp = fueraDeServicio
      ? 0
      : m.disponible !== undefined && m.disponible !== null && Number.isFinite(Number(m.disponible))
      ? Math.max(0, Number(m.disponible))
      : Math.max(0, totalUnidades - prestadas);
    const nombre = m.nombre || m.name || 'Mobiliario';

    catalog.push({
      id: `mob:${placa}`,
      rawId: String(m.id || placa),
      code: placa,
      placa,
      nombre,
      marca: m.material || '',
      modelo: m.dimensiones || '',
      serial: '',
      ubicacion: m.ubicacion_especifica || m.ubicacion || m.sede || 'Medellín',
      ubicacion_estante: m.ubicacion_especifica || '',
      sede: m.sede || 'Medellín',
      unit: 'ud.',
      categoriaKey: 'mobiliario',
      tipoOperacion: 'prestamo',
      modoSeleccion: 'cantidad',
      disponible: disp,
      totalUnidades,
      units: [],
      searchText: [
        placa,
        nombre,
        m.categoria,
        m.material,
        m.color,
        m.sede,
        m.ubicacion_especifica,
      ]
        .filter(Boolean)
        .join(' '),
    });
  }

  return catalog;
}

/**
 * Alterna una categoría activa en el filtro de chips garantizando al menos 1 activa.
 */
export function toggleCategoriaActiva(activas = [], key) {
  if (!CATEGORIA_MAP[key]) return Array.isArray(activas) && activas.length > 0 ? [...activas] : ['equipos'];
  const actual = Array.isArray(activas) ? activas.filter((k) => Boolean(CATEGORIA_MAP[k])) : [];
  if (actual.includes(key)) {
    if (actual.length <= 1) return actual;
    return actual.filter((k) => k !== key);
  }
  return [...actual, key];
}

export function seleccionarTodasCategorias() {
  return [...TODAS_LAS_CATEGORIAS];
}

export function contarDisponiblesPorCategoria(catalog = []) {
  const counts = {
    equipos: 0,
    electronica: 0,
    consumibles: 0,
    papeleria: 0,
    mobiliario: 0,
    total: 0,
  };
  for (const item of Array.isArray(catalog) ? catalog : []) {
    if (!item || !(Number(item.disponible) > 0)) continue;
    if (Object.prototype.hasOwnProperty.call(counts, item.categoriaKey)) {
      counts[item.categoriaKey] += 1;
      counts.total += 1;
    }
  }
  return counts;
}

/**
 * Alterna la selección individual de una placa para Equipos Tecnológicos.
 */
export function togglePlacaEnCarrito(carrito = [], item, unit) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  const placa = String(unit?.placa || unit?.code || '').trim();
  if (!item || !placa) return safeCart;
  const key = `eq:${placa}`;
  const existe = safeCart.some((s) => s.key === key);
  if (existe) {
    return safeCart.filter((s) => s.key !== key);
  }
  return [
    ...safeCart,
    {
      key,
      categoriaKey: 'equipos',
      tipoOperacion: 'prestamo',
      modoSeleccion: 'placas',
      itemId: item.id,
      rawId: String(unit?.dbId || unit?.id || item.rawId || placa),
      placa,
      code: placa,
      nombre: item.nombre || item.name || 'Equipo Tecnológico',
      serial: unit?.serial && unit.serial !== '—' ? unit.serial : '',
      unit: 'ud.',
      cantidad: 1,
      maxStock: 1,
    },
  ];
}

/**
 * Selecciona o quita todas las placas disponibles de un Equipo Tecnológico.
 */
export function toggleTodasPlacasEnCarrito(carrito = [], item, unidadesDisponibles = []) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  if (!item) return safeCart;
  const placasEquipo = (Array.isArray(unidadesDisponibles) ? unidadesDisponibles : [])
    .map((u) => ({ unit: u, placa: String(u?.placa || u?.code || '').trim() }))
    .filter((entry) => Boolean(entry.placa));

  if (placasEquipo.length === 0) return safeCart;

  const keysEquipo = new Set(placasEquipo.map((p) => `eq:${p.placa}`));
  const todasActivas = placasEquipo.every((p) => safeCart.some((s) => s.key === `eq:${p.placa}`));
  const resto = safeCart.filter((s) => !keysEquipo.has(s.key));

  if (todasActivas) return resto;

  return [
    ...resto,
    ...placasEquipo.map(({ unit, placa }) => ({
      key: `eq:${placa}`,
      categoriaKey: 'equipos',
      tipoOperacion: 'prestamo',
      modoSeleccion: 'placas',
      itemId: item.id,
      rawId: String(unit?.dbId || unit?.id || item.rawId || placa),
      placa,
      code: placa,
      nombre: item.nombre || item.name || 'Equipo Tecnológico',
      serial: unit?.serial && unit.serial !== '—' ? unit.serial : '',
      unit: 'ud.',
      cantidad: 1,
      maxStock: 1,
    })),
  ];
}

/**
 * Agrega un ítem por cantidad al carrito con 1 unidad si aún no existe (sin reiniciar ni perder otros ítems).
 */
export function agregarItemRapidoAlCarrito(carrito = [], item) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  if (!item || item.modoSeleccion === 'placas') return safeCart;
  const maxStock = Math.max(0, Number(item.disponible) || 0);
  if (maxStock <= 0) return safeCart;

  const key = `${item.categoriaKey}:${item.rawId || item.code || item.id}`;
  if (safeCart.some((s) => s.key === key)) {
    return safeCart;
  }

  const meta = CATEGORIA_MAP[item.categoriaKey] || CATEGORIA_MAP.consumibles;
  return [
    ...safeCart,
    {
      key,
      categoriaKey: item.categoriaKey,
      tipoOperacion: meta.tipoOperacion,
      modoSeleccion: 'cantidad',
      itemId: item.id,
      rawId: item.rawId || item.code || item.id,
      placa: item.placa || item.code || item.rawId,
      code: item.code || item.rawId || item.placa,
      nombre: item.nombre || 'Ítem',
      serial: item.serial || '',
      unit: item.unit || 'und',
      cantidad: 1,
      maxStock,
    },
  ];
}

/**
 * Actualiza la cantidad de una entrada existente por cantidad, acotada entre 1 y maxStock.
 */
export function actualizarCantidadEntradaCarrito(carrito = [], key, nuevaCantidad) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  return safeCart.map((entry) => {
    if (entry.key !== key) return entry;
    const parsed = parseInt(nuevaCantidad, 10);
    const minVal = 1;
    const maxVal = Math.max(1, Number(entry.maxStock) || 1);
    const clamped = Number.isFinite(parsed) ? Math.max(minVal, Math.min(maxVal, parsed)) : minVal;
    return { ...entry, cantidad: clamped };
  });
}

/**
 * Fija la cantidad de un ítem por cantidad (0 lo quita del carrito, >=1 hace clamp con disponible).
 */
export function fijarCantidadEnCarrito(carrito = [], item, cantidad) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  if (!item || item.modoSeleccion === 'placas') return safeCart;
  const key = `${item.categoriaKey}:${item.rawId || item.code || item.id}`;
  const maxStock = Math.max(0, Number(item.disponible) || 0);
  const parsed = parseInt(cantidad, 10);
  const n = Number.isFinite(parsed) ? Math.max(0, Math.min(maxStock, parsed)) : 0;

  if (n <= 0) {
    return safeCart.filter((s) => s.key !== key);
  }

  const existente = safeCart.find((s) => s.key === key);
  if (existente) {
    return safeCart.map((s) => (s.key === key ? { ...s, cantidad: n, maxStock } : s));
  }

  const meta = CATEGORIA_MAP[item.categoriaKey] || CATEGORIA_MAP.consumibles;
  return [
    ...safeCart,
    {
      key,
      categoriaKey: item.categoriaKey,
      tipoOperacion: meta.tipoOperacion,
      modoSeleccion: 'cantidad',
      itemId: item.id,
      rawId: item.rawId || item.code || item.id,
      placa: item.placa || item.code || item.rawId,
      code: item.code || item.rawId || item.placa,
      nombre: item.nombre || 'Ítem',
      serial: item.serial || '',
      unit: item.unit || 'und',
      cantidad: n,
      maxStock,
    },
  ];
}

export function quitarEntradaCarrito(carrito = [], key) {
  return (Array.isArray(carrito) ? carrito : []).filter((s) => s.key !== key);
}

/**
 * Calcula métricas agregadas del carrito actual.
 */
export function resumenCarrito(carrito = []) {
  const safeCart = Array.isArray(carrito) ? carrito : [];
  const categoriasPresentes = [];
  const vistos = new Set();
  let totalUnidades = 0;
  let tieneRetornables = false;
  let tieneEntregas = false;

  for (const s of safeCart) {
    if (!s) continue;
    const qty = Math.max(0, Number(s.cantidad) || 0);
    if (qty <= 0) continue;
    totalUnidades += qty;
    if (!vistos.has(s.categoriaKey)) {
      vistos.add(s.categoriaKey);
      categoriasPresentes.push(s.categoriaKey);
    }
    if (s.tipoOperacion === 'prestamo') tieneRetornables = true;
    else tieneEntregas = true;
  }

  return {
    totalUnidades,
    totalEntradas: safeCart.length,
    categoriasPresentes,
    cantidadCategorias: categoriasPresentes.length,
    tieneRetornables,
    tieneEntregas,
    esMixto: tieneRetornables && tieneEntregas,
  };
}

/**
 * Agrupa el carrito en los 5 módulos de persistencia.
 */
export function agruparCarritoPorModulo(carrito = []) {
  const grupos = {
    equipos: [],
    electronica: [],
    mobiliario: [],
    consumibles: [],
    papeleria: [],
  };

  for (const entry of Array.isArray(carrito) ? carrito : []) {
    if (!entry || !(Number(entry.cantidad) > 0)) continue;
    if (Object.prototype.hasOwnProperty.call(grupos, entry.categoriaKey)) {
      grupos[entry.categoriaKey].push(entry);
    }
  }

  return grupos;
}

/**
 * Determina el título dinámico del modal según las categorías seleccionadas y el contenido del carrito.
 */
export function getTituloModalOperacion({ categoriasActivas = [], carrito = [] } = {}) {
  const resumen = resumenCarrito(carrito);
  const activas = Array.isArray(categoriasActivas) ? categoriasActivas : [];

  const keysEvaluar =
    resumen.categoriasPresentes.length > 0
      ? [...new Set([...resumen.categoriasPresentes, ...activas])]
      : activas;

  const tienePrestamo = keysEvaluar.some((k) => CATEGORIA_MAP[k]?.tipoOperacion === 'prestamo');
  const tieneEntrega = keysEvaluar.some((k) => CATEGORIA_MAP[k]?.tipoOperacion === 'entrega');

  if (tienePrestamo && tieneEntrega) {
    return 'Registrar Préstamo / Entrega';
  }
  if (tieneEntrega) {
    return 'Registrar Entrega de Insumos y Papelería';
  }
  if (keysEvaluar.includes('mobiliario') && (keysEvaluar.includes('equipos') || keysEvaluar.includes('electronica'))) {
    return 'Registrar Préstamo de Equipos y Mobiliario';
  }
  if (keysEvaluar.length === 1 && keysEvaluar[0] === 'mobiliario') {
    return 'Registrar Préstamo de Mobiliario';
  }
  return 'Registrar Préstamo de Equipo Tecnológico y de Electrónica';
}

export function getTextoBotonConfirmar(carrito = [], submitting = false) {
  if (submitting) {
    return 'Registrando operación...';
  }
  const { totalUnidades, cantidadCategorias } = resumenCarrito(carrito);
  if (totalUnidades === 0) {
    return 'Confirmar registro (0 uds.)';
  }
  const unitLabel = totalUnidades === 1 ? 'ud.' : 'uds.';
  if (cantidadCategorias <= 1) {
    return `Confirmar registro (${totalUnidades} ${unitLabel})`;
  }
  return `Confirmar registro (${totalUnidades} ${unitLabel} · ${cantidadCategorias} categorías)`;
}
