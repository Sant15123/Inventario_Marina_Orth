import ExcelJS from 'exceljs';
import fileSaver from 'file-saver';

const saveAs = fileSaver?.saveAs || fileSaver;
import { inventoryApi } from './inventoryApi';
import { supabase } from './supabase';
import catalogoPapeleriaFMO from '../data/catalogoPapeleriaFMO.json';
import brandTokens from '../assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json';
import LogoBlancoUrl from '../assets/SIGA_FMO_Brand_Assets_PNG/Logo_version_BLANCO.png';

/**
 * Convierte un HEX (#RRGGBB) a ARGB de 8 caracteres para ExcelJS.
 */
const hexToArgb = (hex, fallback = 'FF7B2CBF') => {
  if (!hex) return fallback;
  const clean = String(hex).trim().replace(/^#/, '').toUpperCase();
  return clean.length === 6 ? `FF${clean}` : fallback;
};

/**
 * Paleta Oficial Fundación Marina Orth / Visorth (src/assets/SIGA_FMO_Brand_Assets_PNG/brandTokens.json)
 * Formato ARGB estricto: 8 caracteres hexadecimales sin '#'.
 */
const COLORS = {
  // Primarios Visorth / FMO
  purplePrimary: hexToArgb(brandTokens.primary.purple, 'FF7B2CBF'),     // #7B2CBF
  purpleDark: hexToArgb(brandTokens.primary.purple_dark, 'FF5A189A'),   // #5A189A
  purpleLight: hexToArgb(brandTokens.primary.purple_light, 'FF9D4EDD'), // #9D4EDD
  lime: hexToArgb(brandTokens.primary.lime, 'FFABD037'),                // #ABD037
  navy: hexToArgb(brandTokens.primary.navy, 'FF013A53'),                // #013A53
  gray: hexToArgb(brandTokens.primary.gray, 'FF6D6E71'),                // #6D6E71
  white: 'FFFFFFFF',

  // Superficies y cebreado ejecutivo
  zebraEven: 'FFFFFFFF',
  zebraOdd: 'FFF7F2FC',    // Lavanda muy suave (#F7F2FC)
  borderLight: hexToArgb(brandTokens.surfaces.light_border, 'FFE5E7EB'), // #E5E7EB
  textPrimary: hexToArgb(brandTokens.primary.navy, 'FF013A53'),          // #013A53

  // Semáforo y estados
  criticoBg: hexToArgb(brandTokens.programs.INGLES.soft_bg, 'FFFDECE9'), // #FDECE9
  criticoText: hexToArgb(brandTokens.programs.INGLES.hex, 'FFEF4625'),   // #EF4625
  alertaBg: hexToArgb(brandTokens.programs.HSPV.soft_bg, 'FFFEF6E2'),    // #FEF6E2
  alertaText: 'FFB45309',                                                // #B45309
  operativoBg: hexToArgb(brandTokens.programs.BE.soft_bg, 'FFF4F9E6'),   // #F4F9E6
  operativoText: 'FF3F6212',                                             // #3F6212
};

/**
 * Temas por programa oficial para pestañas (tabColor) y hojas de detalle.
 */
const SHEET_THEMES = {
  resumen: {
    tab: COLORS.purplePrimary, // #7B2CBF
    banner: COLORS.purplePrimary,
    sub: COLORS.purpleDark,    // #5A189A
    header: COLORS.purplePrimary,
    total: COLORS.navy,        // #013A53
    text: COLORS.white,
  },
  activos: {
    tab: hexToArgb(brandTokens.programs.NT.hex, 'FF00ABCC'), // #00ABCC (Nuevas Tecnologías)
    banner: hexToArgb(brandTokens.programs.NT.hex, 'FF00ABCC'),
    sub: 'FF007E99',
    header: hexToArgb(brandTokens.programs.NT.hex, 'FF00ABCC'),
    total: 'FF007E99',
    text: COLORS.white,
  },
  electronica: {
    tab: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'), // #103B56 (Robótica)
    banner: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'),
    sub: 'FF092436',
    header: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'),
    total: 'FF092436',
    text: COLORS.white,
  },
  consumibles: {
    tab: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'), // #103B56 (Robótica)
    banner: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'),
    sub: 'FF092436',
    header: hexToArgb(brandTokens.programs.ROB.hex, 'FF103B56'),
    total: 'FF092436',
    text: COLORS.white,
  },
  mobiliario: {
    tab: COLORS.lime,          // #ABD037
    banner: COLORS.lime,       // #ABD037
    sub: 'FF8EB122',           // #8EB122
    header: COLORS.lime,       // #ABD037
    headerText: COLORS.navy,   // #013A53
    headerBorder: COLORS.navy, // #013A53
    total: 'FF8EB122',
    text: COLORS.navy,         // #013A53 (contraste AA sobre #ABD037)
    subText: COLORS.navy,      // #013A53
    accentBorder: COLORS.navy, // #013A53
  },
  papeleria: {
    tab: hexToArgb(brandTokens.programs.TL.hex, 'FF73479C'), // #73479C (TeachLabs)
    banner: hexToArgb(brandTokens.programs.TL.hex, 'FF73479C'),
    sub: 'FF512D73',
    header: hexToArgb(brandTokens.programs.TL.hex, 'FF73479C'),
    total: 'FF512D73',
    text: COLORS.white,
  },
  prestamos: {
    tab: COLORS.purpleDark, // #5A189A
    banner: COLORS.purplePrimary,
    sub: COLORS.purpleDark,
    header: COLORS.purpleDark,
    total: COLORS.navy,
    text: COLORS.white,
  },
  compras: {
    tab: COLORS.purplePrimary, // #7B2CBF
    banner: COLORS.purplePrimary,
    sub: COLORS.purpleDark,
    header: COLORS.purplePrimary,
    total: COLORS.purpleDark,
    text: COLORS.white,
  },
  historial: {
    tab: COLORS.navy, // #013A53
    banner: COLORS.navy,
    sub: COLORS.purpleDark,
    header: COLORS.purplePrimary,
    total: COLORS.navy,
    text: COLORS.white,
  },
};

/**
 * Sanitiza celdas eliminando caracteres de control ASCII no imprimibles,
 * resolviendo null, undefined y valores numéricos no finitos que corrompen OpenXML.
 */
const sanitizarCelda = (valor, fallback = '') => {
  if (valor === null || valor === undefined) return fallback;
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : 0;
  }
  if (typeof valor === 'boolean') return valor;
  const str = String(valor)
    .replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
  return str || fallback;
};

/**
 * Convierte valores numéricos de stock/cantidad respetando el cero real (0 !== 1).
 */
const parseCantidadSegura = (valor, fallback = 1) => {
  if (valor === undefined || valor === null || valor === '') return fallback;
  const num = Number(valor);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
};

/**
 * Carga opcional de Logo_version_BLANCO.png en ArrayBuffer para insertarlo en el banner con ExcelJS.
 */
async function cargarLogoBlancoBuffer() {
  try {
    if (typeof fetch !== 'function' || !LogoBlancoUrl) return null;
    const resp = await fetch(LogoBlancoUrl);
    if (!resp.ok) return null;
    return await resp.arrayBuffer();
  } catch {
    return null;
  }
}

const THIN_LIGHT_BORDER = {
  top: { style: 'thin', color: { argb: COLORS.borderLight } },
  bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
  left: { style: 'thin', color: { argb: COLORS.borderLight } },
  right: { style: 'thin', color: { argb: COLORS.borderLight } },
};

/**
 * Aplica colores de semáforo institucional a celdas de estado o alerta.
 */
function applyBadgeStyle(cell, rawValue) {
  const est = String(rawValue || '').toLowerCase().trim();
  if (!est) return false;

  if (
    est.includes('crítico') ||
    est.includes('critico') ||
    est.includes('baja') ||
    est.includes('vencid') ||
    est.includes('mora') ||
    est === 'malo' ||
    est.includes('rechaz')
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.criticoBg } };
    cell.font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.criticoText } };
    return true;
  }

  if (
    est.includes('alerta') ||
    est.includes('reabastec') ||
    est.includes('campo') ||
    est === 'prestado' ||
    est === 'activo' ||
    est.includes('manten') ||
    est.includes('repar') ||
    est.includes('regular') ||
    est.includes('pendiente')
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.alertaBg } };
    cell.font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.alertaText } };
    return true;
  }

  if (
    est.includes('operativ') ||
    est.includes('disponible') ||
    est.includes('óptim') ||
    est.includes('optim') ||
    est === 'normal' ||
    est.includes('excelente') ||
    est.includes('nuevo') ||
    est.includes('bueno') ||
    est === 'devuelto' ||
    est === 'completado' ||
    est.includes('reutilizable') ||
    est.includes('dotación') ||
    est.includes('dotacion') ||
    est.includes('aprobad')
  ) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.operativoBg } };
    cell.font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.operativoText } };
    return true;
  }

  return false;
}

/**
 * Aplica estilos limpios y estrictos a cabeceras de tablas según el tema de la hoja.
 */
function styleHeaderCell(
  cell,
  headerColorArgb = COLORS.purplePrimary,
  textColorArgb = COLORS.white,
  align = 'center',
  bottomBorderArgb = COLORS.lime
) {
  cell.font = { name: 'Poppins', size: 10, bold: true, color: { argb: textColorArgb } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColorArgb } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: true };
  cell.border = {
    top: { style: 'thin', color: { argb: headerColorArgb } },
    bottom: { style: 'medium', color: { argb: bottomBorderArgb } },
    left: { style: 'thin', color: { argb: COLORS.borderLight } },
    right: { style: 'thin', color: { argb: COLORS.borderLight } },
  };
}

/**
 * Convierte índice de columna 1-based a letra de Excel (1 -> 'A', 8 -> 'H').
 */
function colIndexToLetter(colIdx) {
  let letter = '';
  let n = colIdx;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter || 'A';
}

/**
 * Crea banner superior (altura 44 pt) con logo en col A y título/subtítulo centrados en el área visible.
 */
function applyDetailBanner(ws, lastColLetter, totalCols, title, subtitle, theme, logoImageId = null) {
  const accentBorder = theme.accentBorder || COLORS.lime;
  const subTextColor = theme.subText || COLORS.white;
  const titleEndCol = colIndexToLetter(Math.min(totalCols, 8));

  const bannerRow = ws.getRow(1);
  bannerRow.height = 44;
  for (let c = 1; c <= totalCols; c++) {
    bannerRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.banner } };
  }
  ws.mergeCells(`B1:${titleEndCol}1`);
  const t1 = ws.getCell('B1');
  t1.value = title;
  t1.font = { name: 'Poppins', size: 14, bold: true, color: { argb: theme.text } };
  t1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.banner } };
  t1.alignment = { horizontal: 'center', vertical: 'middle' };

  if (logoImageId !== null && logoImageId !== undefined) {
    try {
      ws.addImage(logoImageId, {
        tl: { col: 0.28, row: 0.12 },
        ext: { width: 108, height: 44 },
      });
    } catch (_) {}
  }

  const subRow = ws.getRow(2);
  subRow.height = 22;
  for (let c = 1; c <= totalCols; c++) {
    const cell = subRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.sub } };
    cell.border = {
      bottom: { style: 'medium', color: { argb: accentBorder } },
    };
  }
  ws.mergeCells(`B2:${titleEndCol}2`);
  const t2 = ws.getCell('B2');
  t2.value = subtitle;
  t2.font = { name: 'Poppins', size: 10, italic: true, color: { argb: subTextColor } };
  t2.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(3).height = 6;
  ws.getRow(4).height = 6;
}

/**
 * Estiliza la fila de totales de una hoja de detalle de forma uniforme.
 */
function styleDetailTotalRow(row, totalCols, theme, alignMap = {}) {
  const accentBorder = theme.accentBorder || COLORS.lime;
  row.height = 24;
  for (let c = 1; c <= totalCols; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Poppins', size: 10.5, bold: true, color: { argb: theme.text } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: theme.total } };
    cell.alignment = { horizontal: alignMap[c] || 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: accentBorder } },
      bottom: { style: 'medium', color: { argb: accentBorder } },
      left: { style: 'thin', color: { argb: theme.total } },
      right: { style: 'thin', color: { argb: theme.total } },
    };
  }
}

/**
 * Ajusta automáticamente el ancho de columnas en base al contenido (con tope legible).
 */
function autoFitColumns(worksheet, minCol = 1, startRow = 5, margin = 4) {
  worksheet.columns.forEach((col, idx) => {
    if (idx + 1 < minCol) return;
    let maxLength = 0;
    col.eachCell({ includeEmpty: true }, (cell, rowNumber) => {
      if (rowNumber < startRow) return;
      let val = cell.value;
      if (typeof val === 'object' && val !== null) {
        if (val.result !== undefined) val = val.result;
        else if (val.text !== undefined) val = val.text;
      }
      if (val !== null && val !== undefined) {
        const lines = String(val).split('\n');
        lines.forEach((line) => {
          if (line.length > maxLength) maxLength = line.length;
        });
      }
    });
    col.width = Math.min(Math.max(maxLength + margin, idx === 0 ? 21 : 13), 50);
  });
}

/**
 * Genera y descarga el Libro de Trabajo Maestro Multi-hoja institucional (SIGA-FMO).
 * @param {Object} options - Parámetros opcionales para precarga o filtros
 */
export async function exportarLibroMaestroExcelFMO(options = {}) {
  // 1. Consulta paralela de datos de las colecciones oficiales (sin modificar consultas BD)
  const [activosRaw, electronicaRaw, consumiblesRaw, prestamosRaw, mobiliarioRaw, papeleriaRaw, logoBuffer] = await Promise.all([
    options.activos ? Promise.resolve(options.activos) : inventoryApi.getActivos().catch(() => []),
    options.electronica ? Promise.resolve(options.electronica) : (async () => {
      try {
        if (supabase) {
          const { data, error } = await supabase.from('equipos_electronica').select('*').order('created_at', { ascending: false });
          if (!error && Array.isArray(data) && data.length > 0) return data;
        }
      } catch (_) {}
      return inventoryApi.getEquiposElectronica().catch(() => []);
    })(),
    options.consumibles ? Promise.resolve(options.consumibles) : inventoryApi.getConsumibles().catch(() => []),
    options.prestamos ? Promise.resolve(options.prestamos) : inventoryApi.getPrestamos().catch(() => []),
    options.mobiliario ? Promise.resolve(options.mobiliario) : (async () => {
      try {
        if (supabase) {
          const { data, error } = await supabase.from('mobiliario').select('*').order('created_at', { ascending: false });
          if (!error && Array.isArray(data) && data.length > 0) return data;
        }
      } catch (_) {}
      return inventoryApi.getMobiliario().catch(() => []);
    })(),
    options.papeleria ? Promise.resolve(options.papeleria) : (async () => {
      try {
        if (supabase) {
          const { data, error } = await supabase.from('papeleria').select('*').order('id', { ascending: true });
          if (!error && Array.isArray(data) && data.length > 0) return data;
        }
      } catch (_) {}
      return Array.isArray(catalogoPapeleriaFMO) ? catalogoPapeleriaFMO : [];
    })(),
    cargarLogoBlancoBuffer(),
  ]);

  const activos = Array.isArray(activosRaw) ? activosRaw : (activosRaw?.data || []);
  const electronica = Array.isArray(electronicaRaw) ? electronicaRaw : (electronicaRaw?.data || []);
  const consumibles = Array.isArray(consumiblesRaw) ? consumiblesRaw : (consumiblesRaw?.data || []);
  const prestamos = Array.isArray(prestamosRaw) ? prestamosRaw : (prestamosRaw?.data || []);
  const mobiliario = Array.isArray(mobiliarioRaw) ? mobiliarioRaw : (mobiliarioRaw?.data || []);
  const papeleria = Array.isArray(papeleriaRaw) ? papeleriaRaw : (papeleriaRaw?.data || []);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA-FMO';
  workbook.created = new Date();
  workbook.modified = new Date();

  const hoy = new Date();
  const dia = String(hoy.getDate()).padStart(2, '0');
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const anio = hoy.getFullYear();
  const fechaEmisionDDMMAAAA = `${dia}/${mes}/${anio}`;
  const fechaArchivoYYYYMMDD = `${anio}${mes}${dia}`;

  // Métricas globales precalculadas
  const totalActivos = activos.length;
  const totalElectronica = electronica.length;
  const totalMobiliario = mobiliario.length;
  const totalConsumibles = consumibles.length;
  const totalPapeleria = papeleria.length;

  const totalValorActivos = activos.reduce((acc, a) => {
    return acc + Number(a.valor_unitario ?? a.valor_compra ?? a.precio ?? 0);
  }, 0);

  const totalValorElectronica = electronica.reduce((acc, e) => {
    return acc + Number(e.valor_estimado ?? e.valor ?? 0);
  }, 0);

  const totalCantidadElectronica = electronica.reduce((acc, e) => {
    return acc + parseCantidadSegura(e.cantidad, 1);
  }, 0);

  const totalCantidadConsumibles = consumibles.reduce((acc, c) => {
    return acc + parseCantidadSegura(c.disponible ?? c.quantity, 0);
  }, 0);

  const totalMinimoConsumibles = consumibles.reduce((acc, c) => {
    return acc + parseCantidadSegura(c.minimo ?? c.minStock, 5);
  }, 0);

  const totalCantidadMobiliario = mobiliario.reduce((acc, m) => {
    return acc + parseCantidadSegura(m.cantidad ?? m.disponible, 1);
  }, 0);

  const totalCantidadPapeleria = papeleria.reduce((acc, p) => {
    return acc + parseCantidadSegura(p.disponible ?? p.quantity, 0);
  }, 0);

  const totalMinimoPapeleria = papeleria.reduce((acc, p) => {
    return acc + parseCantidadSegura(p.minimo ?? p.minStock, 3);
  }, 0);

  const roboticaAlertas = consumibles.filter((c) => {
    const disp = parseCantidadSegura(c.disponible ?? c.quantity, 0);
    const min = parseCantidadSegura(c.minimo ?? c.minStock, 5);
    return disp <= min;
  });

  const papeleriaAlertas = papeleria.filter((p) => {
    const disp = parseCantidadSegura(p.disponible ?? p.quantity, 0);
    const min = parseCantidadSegura(p.minimo ?? p.minStock, 3);
    return disp <= min;
  });

  const listaAlertas = [
    ...roboticaAlertas.map((c) => {
      const disp = parseCantidadSegura(c.disponible ?? c.quantity, 0);
      const min = parseCantidadSegura(c.minimo ?? c.minStock, 5);
      return {
        nombre: sanitizarCelda(c.material || c.name, 'Insumo Robótica'),
        tipo: 'Robótica / STEAM',
        disponible: disp,
        minimo: min,
        diferencia: disp - min,
      };
    }),
    ...papeleriaAlertas.map((p) => {
      const disp = parseCantidadSegura(p.disponible ?? p.quantity, 0);
      const min = parseCantidadSegura(p.minimo ?? p.minStock, 3);
      return {
        nombre: sanitizarCelda(p.material || p.name, 'Insumo Papelería'),
        tipo: 'Papelería / Didáctico',
        disponible: disp,
        minimo: min,
        diferencia: disp - min,
      };
    }),
  ].sort((a, b) => a.diferencia - b.diferencia).slice(0, 10);

  const estadosMobiliario = { Excelente: 0, Bueno: 0, Regular: 0, Malo: 0 };
  mobiliario.forEach((m) => {
    const est = String(m.estado_conservacion || m.estado || m.condicion || '').toLowerCase();
    if (est.includes('excelente') || est.includes('nuevo')) {
      estadosMobiliario.Excelente++;
    } else if (est.includes('regular') || est.includes('repar') || est.includes('manten')) {
      estadosMobiliario.Regular++;
    } else if (est.includes('malo') || est.includes('danad') || est.includes('baja')) {
      estadosMobiliario.Malo++;
    } else {
      estadosMobiliario.Bueno++;
    }
  });

  const sedesClave = ['Medellín', 'Santuario', 'Villa del Socorro'];
  const sedesMap = {};
  sedesClave.forEach((s) => {
    sedesMap[s] = { equipos: 0, mobiliario: 0, total: 0 };
  });
  sedesMap['Otras Sedes / Sin Asignar'] = { equipos: 0, mobiliario: 0, total: 0 };

  const getSedeBucket = (sedeStr) => {
    const s = String(sedeStr || '').toLowerCase();
    if (s.includes('medell')) return 'Medellín';
    if (s.includes('santuario')) return 'Santuario';
    if (s.includes('villa') || s.includes('socorro')) return 'Villa del Socorro';
    return 'Otras Sedes / Sin Asignar';
  };

  activos.forEach((a) => {
    const b = getSedeBucket(a.sede || a.ubicacion);
    if (!sedesMap[b]) sedesMap[b] = { equipos: 0, mobiliario: 0, total: 0 };
    sedesMap[b].equipos++;
    sedesMap[b].total++;
  });

  mobiliario.forEach((m) => {
    const b = getSedeBucket(m.sede || m.ubicacion);
    if (!sedesMap[b]) sedesMap[b] = { equipos: 0, mobiliario: 0, total: 0 };
    sedesMap[b].mobiliario++;
    sedesMap[b].total++;
  });

  // Registrar una sola vez Logo_version_BLANCO.png para reutilizarlo en todas las hojas
  let logoImageId = null;
  if (logoBuffer) {
    try {
      logoImageId = workbook.addImage({
        buffer: logoBuffer,
        extension: 'png',
      });
    } catch (_) {
      logoImageId = null;
    }
  }

  // =========================================================================
  // HOJA 1: "Resumen Ejecutivo"
  // =========================================================================
  const themeResumen = SHEET_THEMES.resumen;
  const sheetResumen = workbook.addWorksheet('Resumen Ejecutivo', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ showGridLines: false }],
    properties: { tabColor: { argb: themeResumen.tab } },
  });

  sheetResumen.getColumn(1).width = 4;   // Margen izquierdo
  sheetResumen.getColumn(2).width = 52;  // Concepto / Nombre
  sheetResumen.getColumn(3).width = 30;  // Tipo / Detalle
  sheetResumen.getColumn(4).width = 22;  // Stock / Sede
  sheetResumen.getColumn(5).width = 22;  // Mínimo / Equipos
  sheetResumen.getColumn(6).width = 24;  // Estado / Mobiliario

  // Banner principal (B2:F2) con logo alineado al borde izquierdo de la columna B
  sheetResumen.mergeCells('B2:F2');
  const cellTitulo = sheetResumen.getCell('B2');
  cellTitulo.value = 'FUNDACIÓN MARINA ORTH — BALANCE CONSOLIDADO DE INVENTARIO';
  cellTitulo.font = { name: 'Poppins', size: 14.5, bold: true, color: { argb: COLORS.white } };
  cellTitulo.alignment = {
    horizontal: 'center',
    vertical: 'middle',
  };
  cellTitulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.purplePrimary } };
  sheetResumen.getRow(2).height = 52;

  if (logoImageId !== null) {
    try {
      sheetResumen.addImage(logoImageId, {
        tl: { col: 1.22, row: 1.12 },
        ext: { width: 128, height: 52 },
      });
    } catch (_) {}
  }

  // Franja de subtítulo (B3:F3) con borde inferior verde lima #ABD037
  sheetResumen.mergeCells('B3:F3');
  const rowSubResumen = sheetResumen.getRow(3);
  rowSubResumen.height = 22;
  const cellSub = sheetResumen.getCell('B3');
  cellSub.value = `SIGA-FMO | Reporte Oficial emitido el ${fechaEmisionDDMMAAAA} | Total Existencias: ${totalActivos + totalElectronica + totalMobiliario + totalConsumibles + totalPapeleria} registros`;
  cellSub.font = { name: 'Poppins', size: 10, italic: true, color: { argb: COLORS.white } };
  cellSub.alignment = { horizontal: 'center', vertical: 'middle' };
  for (let c = 2; c <= 6; c++) {
    const cell = rowSubResumen.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.purpleDark } };
    cell.border = {
      bottom: { style: 'medium', color: { argb: COLORS.lime } },
    };
  }

  sheetResumen.getRow(4).height = 10;
  let rIdx = 5;

  const aplicarEstiloSeccion = (rowNum, titulo) => {
    sheetResumen.mergeCells(`B${rowNum}:F${rowNum}`);
    const row = sheetResumen.getRow(rowNum);
    row.height = 25;
    const c = sheetResumen.getCell(`B${rowNum}`);
    c.value = titulo;
    c.font = { name: 'Poppins', size: 11, bold: true, color: { argb: COLORS.white } };
    c.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    for (let col = 2; col <= 6; col++) {
      row.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
    }
  };

  const aplicarFilaSubheader = (rowNum, valores) => {
    const row = sheetResumen.getRow(rowNum);
    row.height = 38;
    valores.forEach((val, i) => {
      const c = row.getCell(i + 2);
      c.value = val;
      styleHeaderCell(c, COLORS.purplePrimary, COLORS.white, i >= 2 ? 'center' : 'left');
    });
  };

  // BLOQUE 1: BALANCE GENERAL DE EXISTENCIAS
  aplicarEstiloSeccion(rIdx, '1. BALANCE GENERAL DE EXISTENCIAS');
  rIdx++;
  aplicarFilaSubheader(rIdx, ['Categoría de Inventario', 'Tipo de Control', 'Total Registros', 'Disponibilidad', 'Estado Operativo']);
  rIdx++;

  const existenciasData = [
    ['Equipos Tecnológicos (Cómputo / Robótica)', 'Placa ACT-FMO / Serial', totalActivos, `${activos.filter((a) => (a.estado || '').toLowerCase() === 'disponible').length} en bodega`, 'Operativo'],
    ['Equipos de Electrónica e Instrumentación', 'Placa ELE-FMO / Serial', totalElectronica, `${electronica.filter((e) => (e.estado || '').toLowerCase() === 'disponible').length} en bodega`, 'Reutilizable'],
    ['Consumibles de Robótica STEAM', 'Código Rob-XXXX', totalConsumibles, `${roboticaAlertas.length} en alerta`, roboticaAlertas.length > 0 ? 'Reabastecer' : 'Óptimo'],
    ['Referencias de Papelería e Insumos', 'Código Pape-XXXX', totalPapeleria, `${papeleriaAlertas.length} en alerta`, papeleriaAlertas.length > 0 ? 'Reabastecer' : 'Óptimo'],
    ['Mobiliario', 'Placa MOB-XXXX', totalMobiliario, `${mobiliario.filter((m) => (m.estado || '').toLowerCase() === 'bueno' || (m.estado_conservacion || '').toLowerCase() === 'bueno').length} operativos`, 'Dotación'],
  ];

  existenciasData.forEach((rowVals, idx) => {
    const row = sheetResumen.getRow(rIdx);
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    rowVals.forEach((val, cIdx) => {
      const c = row.getCell(cIdx + 2);
      c.value = val;
      c.font = { name: 'Poppins', size: 10, bold: cIdx === 0 || cIdx === 2, color: { argb: COLORS.textPrimary } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c.alignment = { horizontal: cIdx >= 2 ? 'center' : 'left', vertical: 'middle' };
      c.border = THIN_LIGHT_BORDER;
      if (cIdx === 4) {
        applyBadgeStyle(c, val);
      }
    });
    row.height = 21;
    rIdx++;
  });

  rIdx++;

  // BLOQUE 2: SEMÁFORO Y ALERTAS DE STOCK MÍNIMO
  aplicarEstiloSeccion(rIdx, '2. SEMÁFORO Y ALERTAS DE STOCK MÍNIMO (REABASTECIMIENTO)');
  rIdx++;

  const rowSem = sheetResumen.getRow(rIdx);
  sheetResumen.mergeCells(`B${rIdx}:C${rIdx}`);
  rowSem.getCell(2).value = `Insumos de Robótica con Stock Bajo (≤ Mínimo): ${roboticaAlertas.length}`;
  rowSem.getCell(2).font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.navy } };
  rowSem.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
  for (let col = 2; col <= 3; col++) {
    rowSem.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.alertaBg } };
    rowSem.getCell(col).border = THIN_LIGHT_BORDER;
  }

  sheetResumen.mergeCells(`D${rIdx}:F${rIdx}`);
  rowSem.getCell(4).value = `Insumos de Papelería con Stock Bajo (≤ Mínimo): ${papeleriaAlertas.length}`;
  rowSem.getCell(4).font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.criticoText } };
  rowSem.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
  for (let col = 4; col <= 6; col++) {
    rowSem.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.criticoBg } };
    rowSem.getCell(col).border = THIN_LIGHT_BORDER;
  }
  rowSem.height = 24;
  rIdx++;

  aplicarFilaSubheader(rIdx, ['Top 10 Materiales que Requieren Reabastecimiento Urgente', 'Tipo de Insumo', 'Stock Actual', 'Mínimo Requerido', 'Estado Alerta']);
  rIdx++;

  if (listaAlertas.length === 0) {
    const row = sheetResumen.getRow(rIdx);
    sheetResumen.mergeCells(`B${rIdx}:F${rIdx}`);
    row.getCell(2).value = 'Todos los insumos de Robótica y Papelería se encuentran por encima del umbral mínimo de seguridad.';
    row.getCell(2).font = { name: 'Poppins', size: 10, bold: true, italic: true, color: { argb: COLORS.operativoText } };
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    for (let col = 2; col <= 6; col++) {
      row.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.operativoBg } };
      row.getCell(col).border = THIN_LIGHT_BORDER;
    }
    row.height = 22;
    rIdx++;
  } else {
    listaAlertas.forEach((item, idx) => {
      const row = sheetResumen.getRow(rIdx);
      const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
      const rowVals = [item.nombre, item.tipo, item.disponible, item.minimo, 'CRÍTICO'];
      rowVals.forEach((val, cIdx) => {
        const c = row.getCell(cIdx + 2);
        c.value = val;
        c.font = { name: 'Poppins', size: 10, bold: cIdx === 2 || cIdx === 4, color: { argb: COLORS.textPrimary } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        c.alignment = { horizontal: cIdx >= 2 ? 'center' : 'left', vertical: 'middle' };
        c.border = THIN_LIGHT_BORDER;
        if (cIdx === 4) {
          applyBadgeStyle(c, val);
        }
      });
      row.height = 20;
      rIdx++;
    });
  }

  rIdx++;

  // BLOQUE 3: ESTADO FÍSICO Y DISTRIBUCIÓN POR SEDE
  aplicarEstiloSeccion(rIdx, '3. ESTADO FÍSICO Y DISTRIBUCIÓN POR SEDE');
  rIdx++;

  aplicarFilaSubheader(rIdx, ['Estado de Conservación (Mobiliario)', 'Cantidad Muebles', 'Sede Formativa FMO', 'Equipos Cómputo', 'Mobiliario Sede']);
  rIdx++;

  const estadosArr = [
    { label: 'Excelente / Como Nuevo', val: estadosMobiliario.Excelente },
    { label: 'Bueno / Totalmente Funcional', val: estadosMobiliario.Bueno },
    { label: 'Regular / Requiere Mantenimiento', val: estadosMobiliario.Regular },
    { label: 'Malo / Candidato a Baja', val: estadosMobiliario.Malo },
  ];

  const sedesRows = [
    { sede: 'Medellín', eq: sedesMap['Medellín']?.equipos || 0, mob: sedesMap['Medellín']?.mobiliario || 0 },
    { sede: 'Santuario', eq: sedesMap['Santuario']?.equipos || 0, mob: sedesMap['Santuario']?.mobiliario || 0 },
    { sede: 'Villa del Socorro', eq: sedesMap['Villa del Socorro']?.equipos || 0, mob: sedesMap['Villa del Socorro']?.mobiliario || 0 },
    { sede: 'Otras Sedes / Sin Asignar', eq: sedesMap['Otras Sedes / Sin Asignar']?.equipos || 0, mob: sedesMap['Otras Sedes / Sin Asignar']?.mobiliario || 0 },
  ];

  for (let i = 0; i < 4; i++) {
    const row = sheetResumen.getRow(rIdx);
    const est = estadosArr[i];
    const s = sedesRows[i];
    const bg = i % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;

    row.getCell(2).value = est.label;
    row.getCell(2).font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };

    row.getCell(3).value = est.val;
    row.getCell(3).font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
    row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(4).value = s.sede;
    row.getCell(4).font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
    row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(5).value = `${s.eq} equipos`;
    row.getCell(5).font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

    row.getCell(6).value = `${s.mob} muebles`;
    row.getCell(6).font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

    for (let c = 2; c <= 6; c++) {
      row.getCell(c).border = THIN_LIGHT_BORDER;
    }
    row.height = 21;
    rIdx++;
  }

  // =========================================================================
  // HOJA 2: "Equipos Tecnológicos" (Nuevas Tecnologías · #00ABCC)
  // =========================================================================
  const themeActivos = SHEET_THEMES.activos;
  const wsActivos = workbook.addWorksheet('Equipos Tecnológicos', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themeActivos.tab } },
  });

  applyDetailBanner(
    wsActivos,
    'L',
    12,
    'FUNDACIÓN MARINA ORTH — EQUIPOS TECNOLÓGICOS',
    `Catálogo Maestro de Equipos y Cómputo (Nuevas Tecnologías) · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${activos.length} activos`,
    themeActivos,
    logoImageId
  );

  const colsActivosDef = [
    { key: 'placa', header: 'Placa / Código', align: 'center' },
    { key: 'nombre', header: 'Nombre del Equipo', align: 'left' },
    { key: 'categoria', header: 'Categoría', align: 'left' },
    { key: 'marca', header: 'Marca', align: 'left' },
    { key: 'modelo', header: 'Modelo', align: 'left' },
    { key: 'serial', header: 'Número de Serie', align: 'left' },
    { key: 'sede', header: 'Sede Asignada', align: 'left' },
    { key: 'responsable', header: 'Responsable / Custodio', align: 'left' },
    { key: 'estado', header: 'Estado Físico', align: 'center' },
    { key: 'condicion', header: 'Condición', align: 'center' },
    { key: 'valor', header: 'Valor Comercial', align: 'right' },
    { key: 'en_contabilidad', header: 'En Contabilidad', align: 'center' },
  ];

  const headerActRow = wsActivos.getRow(5);
  headerActRow.values = colsActivosDef.map((c) => c.header);
  headerActRow.height = 26;
  headerActRow.eachCell((cell, colNumber) => {
    styleHeaderCell(cell, themeActivos.header, themeActivos.text, colsActivosDef[colNumber - 1]?.align || 'center');
  });

  let rAIdx = 6;
  activos.forEach((a, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const row = wsActivos.addRow([
      sanitizarCelda(a.placa || a.code || a.id, 'S/P'),
      sanitizarCelda(a.nombre || a.name || a.material, 'Equipo Tecnológico'),
      sanitizarCelda(a.categoria || a.category, 'Tecnología'),
      sanitizarCelda(a.marca || a.brand, '—'),
      sanitizarCelda(a.modelo || a.model, '—'),
      sanitizarCelda(a.serial || a.serialNumber, '—'),
      sanitizarCelda(a.sede || a.ubicacion || a.location, 'Medellín'),
      sanitizarCelda(a.responsable || a.custodio || a.assignedTo, 'Bodega Central'),
      sanitizarCelda(a.estado, 'Disponible'),
      sanitizarCelda(a.condicion, 'Buen Estado'),
      Number(a.valor_unitario ?? a.valor_compra ?? a.precio ?? 0),
      a.en_contabilidad ? 'Sí' : 'No',
    ]);
    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsActivosDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;

      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colNumber === 11) {
        cell.numFmt = '"$"#,##0.00';
      } else if (colNumber === 9) {
        applyBadgeStyle(cell, cell.value);
      }
    });

    rAIdx++;
  });

  const totActRow = wsActivos.getRow(rAIdx);
  totActRow.getCell(1).value = 'TOTAL:';
  totActRow.getCell(2).value = `${activos.length} activos inventariados`;
  totActRow.getCell(11).value = totalValorActivos;
  totActRow.getCell(11).numFmt = '"$"#,##0.00';
  styleDetailTotalRow(totActRow, 12, themeActivos, { 2: 'left', 11: 'right' });

  if (rAIdx > 6) {
    wsActivos.autoFilter = `A5:L${rAIdx - 1}`;
  }
  autoFitColumns(wsActivos, 1, 5, 4);

  // =========================================================================
  // HOJA 3: "Equipos de Electrónica" (Robótica · #103B56)
  // =========================================================================
  const themeElectronica = SHEET_THEMES.electronica;
  const wsElectronica = workbook.addWorksheet('Equipos de Electrónica', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themeElectronica.tab } },
  });

  applyDetailBanner(
    wsElectronica,
    'O',
    15,
    'FUNDACIÓN MARINA ORTH — EQUIPOS DE ELECTRÓNICA E INSTRUMENTACIÓN',
    `Instrumentación, Herramientas y Placas Reutilizables · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${electronica.length} equipos (${totalCantidadElectronica} uds.)`,
    themeElectronica,
    logoImageId
  );

  const colsElectronicaDef = [
    { key: 'placa', header: 'Placa / Código', align: 'center' },
    { key: 'nombre', header: 'Nombre del Equipo', align: 'left' },
    { key: 'subcategoria', header: 'Subcategoría', align: 'left' },
    { key: 'marca', header: 'Marca', align: 'left' },
    { key: 'modelo', header: 'Modelo', align: 'left' },
    { key: 'serial', header: 'Serial (S/N)', align: 'left' },
    { key: 'cantidad', header: 'Cantidad', align: 'center' },
    { key: 'condicion', header: 'Condición', align: 'center' },
    { key: 'estado', header: 'Estado', align: 'center' },
    { key: 'area', header: 'Programa / Área', align: 'left' },
    { key: 'sede', header: 'Sede', align: 'left' },
    { key: 'ubicacion', header: 'Ubicación Física', align: 'left' },
    { key: 'fecha_adquisicion', header: 'Fecha Adquisición', align: 'center' },
    { key: 'valor', header: 'Valor Estimado (COP)', align: 'right' },
    { key: 'observaciones', header: 'Observaciones', align: 'left' },
  ];

  const headerEleRow = wsElectronica.getRow(5);
  headerEleRow.values = colsElectronicaDef.map((c) => c.header);
  headerEleRow.height = 26;
  headerEleRow.eachCell((cell, colNumber) => {
    styleHeaderCell(cell, themeElectronica.header, themeElectronica.text, colsElectronicaDef[colNumber - 1]?.align || 'center');
  });

  let rEIdx = 6;
  electronica.forEach((e, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const row = wsElectronica.addRow([
      sanitizarCelda(e.placa || e.code || e.id, 'ELE-FMO-000'),
      sanitizarCelda(e.nombre || e.material || e.name, 'Equipo de Electrónica'),
      sanitizarCelda(e.subcategoria || e.categoria, 'Instrumentación'),
      sanitizarCelda(e.marca, '—'),
      sanitizarCelda(e.modelo, '—'),
      sanitizarCelda(e.serial, '—'),
      parseCantidadSegura(e.cantidad, 1),
      sanitizarCelda(e.condicion, 'Bueno'),
      sanitizarCelda(e.estado, 'Disponible'),
      sanitizarCelda(e.area_asignada || e.area, 'Robótica'),
      sanitizarCelda(e.sede, 'Medellín'),
      sanitizarCelda(e.ubicacion, 'Laboratorio'),
      e.fecha_adquisicion ? String(e.fecha_adquisicion).split('T')[0] : '—',
      Number(e.valor_estimado || 0),
      sanitizarCelda(e.observaciones, ''),
    ]);
    row.height = 21;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsElectronicaDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef?.align || 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;
      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colDef?.key === 'valor') {
        cell.numFmt = '"$"#,##0';
      } else if (colDef?.key === 'estado') {
        applyBadgeStyle(cell, cell.value);
      }
    });
    rEIdx++;
  });

  const totEleRow = wsElectronica.getRow(rEIdx);
  totEleRow.getCell(1).value = 'TOTAL:';
  totEleRow.getCell(2).value = `${electronica.length} equipos de electrónica registrados`;
  totEleRow.getCell(7).value = totalCantidadElectronica;
  totEleRow.getCell(14).value = totalValorElectronica;
  totEleRow.getCell(14).numFmt = '"$"#,##0';
  styleDetailTotalRow(totEleRow, 15, themeElectronica, { 2: 'left', 7: 'center', 14: 'right' });

  if (rEIdx > 6) {
    wsElectronica.autoFilter = `A5:O${rEIdx - 1}`;
  }
  autoFitColumns(wsElectronica, 1, 5, 4);

  // =========================================================================
  // HOJA 4: "Robótica y Consumibles" (Robótica · #103B56)
  // =========================================================================
  const themeConsumibles = SHEET_THEMES.consumibles;
  const wsConsumibles = workbook.addWorksheet('Robótica y Consumibles', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themeConsumibles.tab } },
  });

  applyDetailBanner(
    wsConsumibles,
    'I',
    9,
    'FUNDACIÓN MARINA ORTH — MATERIALES Y CONSUMIBLES DE ROBÓTICA',
    `Control de Insumos y Stock en Bodega · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${consumibles.length} ítems`,
    themeConsumibles,
    logoImageId
  );

  const colsConsumiblesDef = [
    { key: 'codigo', header: 'Código', align: 'center' },
    { key: 'material', header: 'Material / Insumo', align: 'left' },
    { key: 'categoria', header: 'Categoría', align: 'left' },
    { key: 'disponible', header: 'Stock Disponible', align: 'center' },
    { key: 'minimo', header: 'Stock Mínimo', align: 'center' },
    { key: 'condicion', header: 'Condición', align: 'center' },
    { key: 'estado', header: 'Estado', align: 'center' },
    { key: 'ubicacion', header: 'Ubicación Física', align: 'left' },
    { key: 'observaciones', header: 'Observaciones', align: 'left' },
  ];

  const headerConsRow = wsConsumibles.getRow(5);
  headerConsRow.values = colsConsumiblesDef.map((c) => c.header);
  headerConsRow.height = 26;
  headerConsRow.eachCell((cell, colNumber) => {
    styleHeaderCell(cell, themeConsumibles.header, themeConsumibles.text, colsConsumiblesDef[colNumber - 1]?.align || 'center');
  });

  let rCIdx = 6;
  consumibles.forEach((c, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const disp = parseCantidadSegura(c.disponible ?? c.quantity, 0);
    const min = parseCantidadSegura(c.minimo ?? c.minStock, 5);
    const esAlerta = disp <= min;

    const row = wsConsumibles.addRow([
      sanitizarCelda(c.id, `Rob${String(idx + 1).padStart(4, '0')}`),
      sanitizarCelda(c.material || c.name, 'Insumo'),
      sanitizarCelda(c.categoria || c.category, 'Robótica'),
      disp,
      min,
      sanitizarCelda(c.condicion, 'Nuevo'),
      sanitizarCelda(c.estado, 'Bueno'),
      sanitizarCelda(c.ubicacion || c.location, 'Oficina FMO'),
      sanitizarCelda(c.observaciones || c.descripcion || c.description, '—'),
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsConsumiblesDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;

      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colNumber === 4 && esAlerta) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.criticoBg } };
        cell.font = { name: 'Poppins', size: 10.5, bold: true, color: { argb: COLORS.criticoText } };
      } else if (colNumber === 7) {
        applyBadgeStyle(cell, cell.value);
      }
    });

    rCIdx++;
  });

  const totConsRow = wsConsumibles.getRow(rCIdx);
  totConsRow.getCell(1).value = 'TOTAL:';
  totConsRow.getCell(2).value = `${consumibles.length} tipos de materiales`;
  totConsRow.getCell(4).value = totalCantidadConsumibles;
  totConsRow.getCell(5).value = totalMinimoConsumibles;
  styleDetailTotalRow(totConsRow, 9, themeConsumibles, { 2: 'left' });

  if (rCIdx > 6) {
    wsConsumibles.autoFilter = `A5:I${rCIdx - 1}`;
  }
  autoFitColumns(wsConsumibles, 1, 5, 4);

  // =========================================================================
  // HOJA 5: "Mobiliario" (Verde Institucional · #ABD037)
  // =========================================================================
  const themeMobiliario = SHEET_THEMES.mobiliario;
  const wsMobiliario = workbook.addWorksheet('Mobiliario', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themeMobiliario.tab } },
  });

  applyDetailBanner(
    wsMobiliario,
    'N',
    14,
    'FUNDACIÓN MARINA ORTH — INVENTARIO DE MOBILIARIO',
    `Dotación, Mesas de Robótica y Sillería · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${mobiliario.length} muebles`,
    themeMobiliario,
    logoImageId
  );

  const colsMobiliarioDef = [
    { key: 'placa', header: 'Placa / Código', align: 'center' },
    { key: 'nombre', header: 'Nombre del Mueble', align: 'left' },
    { key: 'categoria', header: 'Categoría', align: 'left' },
    { key: 'sede', header: 'Sede Formativa', align: 'left' },
    { key: 'ubicacion_especifica', header: 'Ubicación Específica', align: 'left' },
    { key: 'material', header: 'Material Principal', align: 'left' },
    { key: 'color', header: 'Color', align: 'center' },
    { key: 'dimensiones', header: 'Dimensiones', align: 'center' },
    { key: 'estado_conservacion', header: 'Estado Conservación', align: 'center' },
    { key: 'cantidad', header: 'Cantidad', align: 'center' },
    { key: 'fecha_adquisicion', header: 'Fecha Adquisición', align: 'center' },
    { key: 'proveedor_origen', header: 'Proveedor / Origen', align: 'left' },
    { key: 'observaciones', header: 'Observaciones', align: 'left' },
    { key: 'en_contabilidad', header: 'En Contabilidad', align: 'center' },
  ];

  const headerMobRow = wsMobiliario.getRow(5);
  headerMobRow.values = colsMobiliarioDef.map((c) => c.header);
  headerMobRow.height = 26;
  headerMobRow.eachCell((cell, colNumber) => {
    styleHeaderCell(
      cell,
      themeMobiliario.header,
      themeMobiliario.headerText || themeMobiliario.text,
      colsMobiliarioDef[colNumber - 1]?.align || 'center',
      themeMobiliario.headerBorder || themeMobiliario.accentBorder
    );
  });

  let rMIdx = 6;
  mobiliario.forEach((m, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const row = wsMobiliario.addRow([
      sanitizarCelda(m.placa || m.code || m.id, 'S/P'),
      sanitizarCelda(m.nombre || m.name || m.material, 'Mobiliario'),
      sanitizarCelda(m.categoria || m.subcategoria || m.category, 'Mesas y Escritorios'),
      sanitizarCelda(m.sede || m.ubicacion, 'Medellín'),
      sanitizarCelda(m.ubicacion_especifica || m.ubicacion_estante || m.espacio, '—'),
      sanitizarCelda(m.material, '—'),
      sanitizarCelda(m.color, '—'),
      sanitizarCelda(m.dimensiones, '—'),
      sanitizarCelda(m.estado_conservacion || m.estado || m.condicion, 'Bueno'),
      parseCantidadSegura(m.cantidad ?? m.disponible, 1),
      m.fecha_adquisicion ? String(m.fecha_adquisicion).split('T')[0] : '—',
      sanitizarCelda(m.proveedor_origen || m.proveedor || m.origen, '—'),
      sanitizarCelda(m.observaciones || m.descripcion, '—'),
      m.en_contabilidad ? 'Sí' : 'No',
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsMobiliarioDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;

      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colNumber === 9) {
        applyBadgeStyle(cell, cell.value);
      }
    });

    rMIdx++;
  });

  const totMobRow = wsMobiliario.getRow(rMIdx);
  totMobRow.getCell(1).value = 'TOTAL:';
  totMobRow.getCell(2).value = `${mobiliario.length} muebles registrados`;
  totMobRow.getCell(10).value = totalCantidadMobiliario;
  styleDetailTotalRow(totMobRow, 14, themeMobiliario, { 2: 'left' });

  if (rMIdx > 6) {
    wsMobiliario.autoFilter = `A5:N${rMIdx - 1}`;
  }
  autoFitColumns(wsMobiliario, 1, 5, 4);

  // =========================================================================
  // HOJA 6: "Papelería e Insumos" (TeachLabs · #73479C)
  // =========================================================================
  const themePapeleria = SHEET_THEMES.papeleria;
  const wsPapeleria = workbook.addWorksheet('Papelería e Insumos', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themePapeleria.tab } },
  });

  applyDetailBanner(
    wsPapeleria,
    'H',
    8,
    'FUNDACIÓN MARINA ORTH — INVENTARIO DE PAPELERÍA E INSUMOS EDUCATIVOS',
    `Control de Insumos Pedagógicos y Oficina (TeachLabs) · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${papeleria.length} referencias`,
    themePapeleria,
    logoImageId
  );

  const colsPapeleriaDef = [
    { key: 'id', header: 'Código', align: 'center' },
    { key: 'material', header: 'Material / Insumo', align: 'left' },
    { key: 'categoria', header: 'Categoría', align: 'left' },
    { key: 'sede', header: 'Sede Asignada', align: 'left' },
    { key: 'disponible', header: 'Stock Disponible', align: 'center' },
    { key: 'minimo', header: 'Stock Mínimo', align: 'center' },
    { key: 'estado_alerta', header: 'Estado Alerta', align: 'center' },
    { key: 'ubicacion', header: 'Ubicación / Contenedor', align: 'left' },
  ];

  const headerPapRow = wsPapeleria.getRow(5);
  headerPapRow.values = colsPapeleriaDef.map((c) => c.header);
  headerPapRow.height = 26;
  headerPapRow.eachCell((cell, colNumber) => {
    styleHeaderCell(cell, themePapeleria.header, themePapeleria.text, colsPapeleriaDef[colNumber - 1]?.align || 'center');
  });

  let rPaIdx = 6;
  papeleria.forEach((p, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const disp = parseCantidadSegura(p.disponible ?? p.quantity, 0);
    const min = parseCantidadSegura(p.minimo ?? p.minStock, 3);
    const estadoAlerta = disp <= min ? 'CRÍTICO' : 'NORMAL';

    const row = wsPapeleria.addRow([
      sanitizarCelda(p.id, `Pape${String(idx + 1).padStart(4, '0')}`),
      sanitizarCelda(p.material || p.name, 'Insumo Papelería'),
      sanitizarCelda(p.categoria || p.category, 'Papelería'),
      sanitizarCelda(p.sede || p.ubicacion_sede, 'Medellín'),
      disp,
      min,
      estadoAlerta,
      sanitizarCelda(p.ubicacion_estante || p.caja || p.ubicacion || p.location, 'Bodega General'),
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsPapeleriaDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;

      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colNumber === 7) {
        applyBadgeStyle(cell, cell.value);
      }
    });

    rPaIdx++;
  });

  const totPapRow = wsPapeleria.getRow(rPaIdx);
  totPapRow.getCell(1).value = 'TOTAL:';
  totPapRow.getCell(2).value = `${papeleria.length} referencias inventariadas`;
  totPapRow.getCell(5).value = totalCantidadPapeleria;
  totPapRow.getCell(6).value = totalMinimoPapeleria;
  styleDetailTotalRow(totPapRow, 8, themePapeleria, { 2: 'left' });

  if (rPaIdx > 6) {
    wsPapeleria.autoFilter = `A5:H${rPaIdx - 1}`;
  }
  autoFitColumns(wsPapeleria, 1, 5, 4);

  // =========================================================================
  // HOJA 7: "Préstamos y Asignaciones" (Institucional · #5A189A)
  // =========================================================================
  const themePrestamos = SHEET_THEMES.prestamos;
  const wsPrestamos = workbook.addWorksheet('Préstamos y Asignaciones', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    properties: { tabColor: { argb: themePrestamos.tab } },
  });

  applyDetailBanner(
    wsPrestamos,
    'G',
    7,
    'FUNDACIÓN MARINA ORTH — CONTROL DE PRÉSTAMOS Y ASIGNACIONES',
    `Trazabilidad de Custodias y Equipos en Campo · Emisión: ${fechaEmisionDDMMAAAA} · Total: ${prestamos.length} registros`,
    themePrestamos,
    logoImageId
  );

  const colsPrestamosDef = [
    { key: 'codigo', header: 'Código Préstamo', align: 'center' },
    { key: 'responsable', header: 'Responsable / Formador', align: 'left' },
    { key: 'sede', header: 'Sede Destino', align: 'left' },
    { key: 'activo', header: 'Activo Asignado (Placa y Nombre)', align: 'left' },
    { key: 'fecha_salida', header: 'Fecha Salida', align: 'center' },
    { key: 'fecha_devolucion', header: 'Fecha Devolución Estimada', align: 'center' },
    { key: 'estado', header: 'Estado del Préstamo', align: 'center' },
  ];

  const headerPresRow = wsPrestamos.getRow(5);
  headerPresRow.values = colsPrestamosDef.map((c) => c.header);
  headerPresRow.height = 26;
  headerPresRow.eachCell((cell, colNumber) => {
    styleHeaderCell(cell, themePrestamos.header, themePrestamos.text, colsPrestamosDef[colNumber - 1]?.align || 'center');
  });

  let rPIdx = 6;
  prestamos.forEach((p, idx) => {
    const bg = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;
    const idPrestamo = p.id ? `PR-${String(p.id).padStart(4, '0')}` : `PR-${idx + 1}`;
    const placa = sanitizarCelda(p.placa_activo || (p.unitCodes ? p.unitCodes.join(', ') : 'S/P'), 'S/P');
    const nomActivo = sanitizarCelda(p.nombre_activo || p.itemName, '');
    const activoFull = nomActivo ? `[${placa}] ${nomActivo}` : placa;

    const row = wsPrestamos.addRow([
      idPrestamo,
      sanitizarCelda(p.solicitante || p.person, 'Formador FMO'),
      sanitizarCelda(p.sede, 'Medellín'),
      activoFull,
      p.fecha_salida ? String(p.fecha_salida).split('T')[0] : sanitizarCelda(p.date, '—'),
      p.fecha_devolucion_esperada ? String(p.fecha_devolucion_esperada).split('T')[0] : sanitizarCelda(p.expectedReturn, 'Sin fecha pactada'),
      sanitizarCelda(p.estado || (p.status === 'devuelto' ? 'Devuelto' : 'En campo'), 'En campo'),
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsPrestamosDef[colNumber - 1];
      cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = THIN_LIGHT_BORDER;

      if (colNumber === 1) {
        cell.font = { name: 'Poppins', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      } else if (colNumber === 7) {
        applyBadgeStyle(cell, cell.value);
      }
    });

    rPIdx++;
  });

  const totPresRow = wsPrestamos.getRow(rPIdx);
  totPresRow.getCell(1).value = 'TOTAL:';
  totPresRow.getCell(2).value = `${prestamos.length} asignaciones gestionadas`;
  styleDetailTotalRow(totPresRow, 7, themePrestamos, { 2: 'left' });

  if (rPIdx > 6) {
    wsPrestamos.autoFilter = `A5:G${rPIdx - 1}`;
  }
  autoFitColumns(wsPrestamos, 1, 5, 4);

  // Generación segura de buffer y descarga
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const nombreArchivo = `Reporte_Consolidado_SIGA_FMO_${fechaArchivoYYYYMMDD}.xlsx`;
  saveAs(blob, nombreArchivo);
}

// Mantener compatibilidad con llamadas anteriores
export const exportarReporteExcelFMO = exportarLibroMaestroExcelFMO;

/**
 * EXPORTACIÓN ESPECÍFICA: BANDEJA DE COMPRAS Y ADQUISICIONES STEAM
 */
export async function exportarComprasExcelFMO(compras = [], usuarioFiltro = null) {
  let itemsAExportar = Array.isArray(compras) ? compras : [];

  if (itemsAExportar.length === 0) {
    try {
      const { inventoryApi: api } = await import('./inventoryApi');
      const data = await api.getSolicitudesCompra();
      if (Array.isArray(data)) {
        itemsAExportar = data;
      }
    } catch (_) {}
  }

  if (usuarioFiltro && usuarioFiltro !== 'TODOS') {
    const uNorm = String(usuarioFiltro).toLowerCase().trim();
    itemsAExportar = itemsAExportar.filter((s) => {
      const nom = String(s.usuario_nombre || s.items?.[0]?.usuario_nombre || '').toLowerCase().trim();
      return nom === uNorm || nom.includes(uNorm);
    });
  }

  const logoBuffer = await cargarLogoBlancoBuffer();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA-FMO';
  workbook.created = new Date();

  const themeCompras = SHEET_THEMES.compras;
  const ws = workbook.addWorksheet('Compras y Adquisiciones', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
    properties: { tabColor: { argb: themeCompras.tab } },
  });

  const ahora = new Date();
  const fechaStr = ahora.toLocaleDateString('es-CO');
  const horaStr = ahora.toLocaleTimeString('es-CO');
  const filtroTexto = usuarioFiltro && usuarioFiltro !== 'TODOS'
    ? ` · Filtrado para el solicitante: ${usuarioFiltro}`
    : ' · Consolidado General de Todas las Solicitudes';

  const bannerRowCompras = ws.getRow(1);
  bannerRowCompras.height = 42;
  for (let c = 1; c <= 12; c++) {
    bannerRowCompras.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeCompras.banner } };
  }
  ws.mergeCells('B1:H1');
  const titleCell = ws.getCell('B1');
  titleCell.value = 'FUNDACIÓN MARINA ORTH — SISTEMA DE GESTIÓN Y ADQUISICIONES STEAM (SIGA-FMO)';
  titleCell.font = { name: 'Poppins', size: 13, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeCompras.banner } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  if (logoBuffer) {
    try {
      const logoComprasId = workbook.addImage({ buffer: logoBuffer, extension: 'png' });
      ws.addImage(logoComprasId, {
        tl: { col: 0.28, row: 0.12 },
        ext: { width: 102, height: 42 },
      });
    } catch (_) {}
  }

  const subRow = ws.getRow(2);
  subRow.height = 22;
  for (let c = 1; c <= 12; c++) {
    subRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeCompras.sub } };
    subRow.getCell(c).border = { bottom: { style: 'medium', color: { argb: COLORS.lime } } };
  }
  ws.mergeCells('B2:H2');
  const subtitleCell = ws.getCell('B2');
  subtitleCell.value = `REPORTE OFICIAL DE SUGERENCIAS DE COMPRA${filtroTexto} · Generado el ${fechaStr} a las ${horaStr}`;
  subtitleCell.font = { name: 'Poppins', size: 10, italic: true, color: { argb: COLORS.white } };
  subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };

  ws.getRow(3).height = 8;

  const headers = [
    'Solicitante (Usuario)',
    'Sede Destino',
    'Categoría',
    'Producto Sugerido',
    'Cantidad',
    'Precio Estimado Unitario (COP)',
    'Subtotal COP',
    'Enlace de Compra (URL)',
    'Fecha Radicado',
    'Fecha Requerida',
    'Estado Actual',
    'Justificación / Motivo',
  ];

  const headerRow = ws.getRow(4);
  headerRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    styleHeaderCell(cell, themeCompras.header, themeCompras.text, 'center');
  });

  let rIdx = 5;
  let totalPresupuestoGeneral = 0;
  let totalUnidadesGeneral = 0;

  itemsAExportar.forEach((sol) => {
    const itemsList = (Array.isArray(sol.items) && sol.items.length > 0)
      ? sol.items
      : (Array.isArray(sol.items_solicitud) && sol.items_solicitud.length > 0 ? sol.items_solicitud : [sol]);

    itemsList.forEach((it) => {
      const row = ws.getRow(rIdx);
      row.height = 22;

      const userName = sol.usuario_nombre || it.usuario_nombre || 'Docente / Custodio';
      const sede = sol.sede || it.sede || 'Medellín';
      const catDestino = String(it.categoria_destino || it.categoria_sugerida || it.categoria || sol.categoria_destino || 'consumibles').toLowerCase();
      const categoria = catDestino.includes('papel') ? 'Papelería General' : 'Consumibles y Robótica';
      const producto = it.nombre_producto || it.nombre_sugerido || it.nombre_item || it.nombre || 'Producto sugerido';
      const cantidad = parseCantidadSegura(it.cantidad ?? sol.cantidad, 1);
      const precioUnit = Number(it.precio_estimado) || Number(sol.precio_estimado) || 0;
      const subtotal = cantidad * precioUnit;
      const urlCompra = String(it.url_compra || it.url || sol.url_compra || '').trim();
      const fRad = sol.creado_en || sol.fecha_radicado || sol.created_at || '';
      const fReq = sol.fecha_requerida || sol.fecha_devolucion_estimada || '';
      const estado = sol.estado || it.estado || 'PENDIENTE';
      const justificacion = sol.justificacion || sol.motivo || it.justificacion || '';

      totalUnidadesGeneral += cantidad;
      totalPresupuestoGeneral += subtotal;

      const bgArgb = rIdx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;

      row.getCell(1).value = sanitizarCelda(userName);
      row.getCell(2).value = sanitizarCelda(sede);
      row.getCell(3).value = sanitizarCelda(categoria);
      row.getCell(4).value = sanitizarCelda(producto);
      row.getCell(5).value = cantidad;
      row.getCell(6).value = precioUnit;
      row.getCell(7).value = subtotal;

      if (urlCompra) {
        row.getCell(8).value = {
          text: urlCompra.length > 42 ? `${urlCompra.slice(0, 39)}...` : urlCompra,
          hyperlink: urlCompra.startsWith('http') ? urlCompra : `https://${urlCompra}`,
        };
      } else {
        row.getCell(8).value = '—';
      }

      row.getCell(9).value = fRad ? String(fRad).slice(0, 10) : '—';
      row.getCell(10).value = fReq ? String(fReq).slice(0, 10) : '—';
      row.getCell(11).value = sanitizarCelda(estado);
      row.getCell(12).value = sanitizarCelda(justificacion);

      for (let c = 1; c <= 12; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Poppins', size: 10, color: { argb: COLORS.textPrimary } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        cell.border = THIN_LIGHT_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }

      row.getCell(1).font = { name: 'Poppins', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(5).numFmt = '#,##0';
      row.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(6).numFmt = '"$"#,##0';
      row.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(7).numFmt = '"$"#,##0';
      if (urlCompra) {
        row.getCell(8).font = { name: 'Poppins', size: 9.5, color: { argb: COLORS.purplePrimary }, underline: true };
      }
      row.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(10).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };
      applyBadgeStyle(row.getCell(11), estado);

      rIdx++;
    });
  });

  const totalRow = ws.getRow(rIdx);
  totalRow.getCell(4).value = 'TOTALES GENERALES:';
  totalRow.getCell(5).value = totalUnidadesGeneral;
  totalRow.getCell(5).numFmt = '#,##0';
  totalRow.getCell(7).value = totalPresupuestoGeneral;
  totalRow.getCell(7).numFmt = '"$"#,##0';
  styleDetailTotalRow(totalRow, 12, themeCompras, { 4: 'right', 5: 'center', 7: 'right' });

  if (rIdx > 5) {
    ws.autoFilter = `A4:L${rIdx - 1}`;
  }
  autoFitColumns(ws, 1, 4, 3);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const fechaArch = new Date().toISOString().slice(0, 10);
  const userSuffix = usuarioFiltro && usuarioFiltro !== 'TODOS'
    ? `_${String(usuarioFiltro).replace(/\s+/g, '_')}`
    : '_Consolidado';
  const nombreArchivo = `Compras_Adquisiciones_SIGA_FMO${userSuffix}_${fechaArch}.xlsx`;
  saveAs(blob, nombreArchivo);
}

/**
 * Exporta la bitácora completa de historial y movimientos a un archivo Excel (.xlsx).
 * @param {Array} movimientos - Lista de movimientos / auditoría
 */
export async function exportarHistorialExcelFMO(movimientos = []) {
  const logoBuffer = await cargarLogoBlancoBuffer();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA-FMO';
  workbook.created = new Date();

  const themeHistorial = SHEET_THEMES.historial;
  const ws = workbook.addWorksheet('Historial de Movimientos', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
    properties: { tabColor: { argb: themeHistorial.tab } },
  });

  const bannerRowHist = ws.getRow(1);
  bannerRowHist.height = 42;
  for (let c = 1; c <= 11; c++) {
    bannerRowHist.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeHistorial.banner } };
  }
  ws.mergeCells('B1:H1');
  const bannerCell = ws.getCell('B1');
  bannerCell.value = 'FUNDACIÓN MARINA ORTH — BITÁCORA GENERAL DE AUDITORÍA Y MOVIMIENTOS HISTÓRICOS';
  bannerCell.font = { name: 'Poppins', size: 13, bold: true, color: { argb: COLORS.white } };
  bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeHistorial.banner } };
  bannerCell.alignment = { vertical: 'middle', horizontal: 'center' };

  if (logoBuffer) {
    try {
      const logoHistId = workbook.addImage({ buffer: logoBuffer, extension: 'png' });
      ws.addImage(logoHistId, {
        tl: { col: 0.28, row: 0.12 },
        ext: { width: 102, height: 42 },
      });
    } catch (_) {}
  }

  const subRow = ws.getRow(2);
  subRow.height = 22;
  for (let c = 1; c <= 11; c++) {
    subRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: themeHistorial.sub } };
    subRow.getCell(c).border = { bottom: { style: 'medium', color: { argb: COLORS.lime } } };
  }
  ws.mergeCells('B2:H2');
  const subCell = ws.getCell('B2');
  const hoyStr = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  subCell.value = `Generado el ${hoyStr} | Sistema Integrado de Gestión y Auditoría (SIGA-FMO) | Total de registros: ${movimientos.length}`;
  subCell.font = { name: 'Poppins', size: 9.5, italic: true, color: { argb: COLORS.white } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };

  ws.getRow(3).height = 8;

  const headers = [
    'N.°',
    'Fecha',
    'Hora',
    'Tipo de Movimiento',
    'Elemento / Entidad',
    'Código / Placa / Radicado',
    'Cantidad',
    'Responsable / Ejecutor',
    'Sede Destino',
    'Motivo / Detalle Institucional',
    'Estado',
  ];

  const headerRow = ws.getRow(4);
  headerRow.height = 26;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    styleHeaderCell(
      cell,
      themeHistorial.header,
      themeHistorial.text,
      idx === 0 || idx === 6 || idx === 10 ? 'center' : 'left'
    );
  });

  let rIdx = 5;
  (movimientos || []).forEach((m, idx) => {
    const row = ws.getRow(rIdx);
    row.height = 20;
    const bgColor = idx % 2 === 0 ? COLORS.zebraEven : COLORS.zebraOdd;

    const rawFecha = m.fecha || m.fullDate || m.date || m.created_at || '';
    let fechaStr = '';
    let horaStr = '';
    if (rawFecha) {
      try {
        const d = new Date(rawFecha);
        if (!isNaN(d.getTime())) {
          fechaStr = d.toISOString().slice(0, 10);
          horaStr = d.toTimeString().slice(0, 8);
        } else {
          fechaStr = String(rawFecha).slice(0, 10);
        }
      } catch {
        fechaStr = String(rawFecha).slice(0, 10);
      }
    }

    const ref = m.id_referencia || m.itemId || m.placa || m.placa_o_id || '';
    const refLimpia = String(ref).startsWith('c04db665') ? ref.slice(0, 8).toUpperCase() : ref;

    row.getCell(1).value = idx + 1;
    row.getCell(2).value = fechaStr || '—';
    row.getCell(3).value = horaStr || '—';
    row.getCell(4).value = sanitizarCelda(m.tipo || m.type, 'Movimiento');
    row.getCell(5).value = sanitizarCelda(m.elemento || m.itemName || m.elemento_nombre, 'Material / Registro');
    row.getCell(6).value = sanitizarCelda(refLimpia, 'N/A');
    row.getCell(7).value = parseCantidadSegura(m.cantidad ?? m.qty, 1);
    row.getCell(8).value = sanitizarCelda(m.responsable || m.person, 'Administrador FMO');
    row.getCell(9).value = sanitizarCelda(m.sede, 'Medellín');
    row.getCell(10).value = sanitizarCelda(m.motivo || m.detalles || m.motive, '—');
    row.getCell(11).value = sanitizarCelda(m.status, 'Cerrado');

    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Poppins', size: 9.5, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 6 || c === 7 || c === 11 ? 'center' : 'left',
      };
      cell.border = THIN_LIGHT_BORDER;
    }

    rIdx++;
  });

  if (rIdx > 5) {
    ws.autoFilter = `A4:K${rIdx - 1}`;
  }
  autoFitColumns(ws, 1, 4, 3);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const fechaArch = new Date().toISOString().slice(0, 10);
  const nombreArchivo = `Historial_Movimientos_SIGA_FMO_${fechaArch}.xlsx`;
  saveAs(blob, nombreArchivo);
}
