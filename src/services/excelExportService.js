import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { inventoryApi } from './inventoryApi';
import { supabase } from './supabase';
import catalogoPapeleriaFMO from '../data/catalogoPapeleriaFMO.json';

/**
 * Paleta Institucional Verde Lima Fundación Marina Orth
 * Formato ARGB estricto: 8 caracteres hexadecimales sin '#'
 */
const COLORS = {
  // Banner Principal
  limePrimary: 'FF84CC16',      // Verde Lima corporativo (#84CC16)
  limeMedium: 'FF65A30D',       // Verde Lima medio (#65A30D)
  limeLight: 'FFBEF264',        // Verde Lima claro (#BEF264)
  
  // Cabeceras y Fondos Oscuros Institucionales
  headerGreenDark: 'FF14532D',  // Verde bosque oscuro institucional (#14532D)
  headerBorderLime: 'FF84CC16', // Borde inferior Verde Lima (#84CC16)
  titleDark: 'FF0B132B',        // Texto oscuro contrastante (#0B132B)
  white: 'FFFFFFFF',            // Blanco (#FFFFFF)
  
  // Zebra Striping
  zebraEven: 'FFFFFFFF',        // Blanco (#FFFFFF)
  zebraOdd: 'FFF7FEE7',         // Verde lima muy sutil (#F7FEE7 / lima 50)
  
  // Bordes y Textos
  borderLight: 'FFE2E8F0',      // Slate-200
  borderDark: 'FF166534',       // Verde 800
  textPrimary: 'FF0F172A',      // Slate-900
  
  // Badges de Estados según requerimiento institucional
  dispBg: 'FFD9F99D', dispText: 'FF365314',     // Disponible / Devuelto / Normal: Verde lima claro
  campoBg: 'FFFEF08A', campoText: 'FF854D0E',   // En campo / Prestado: Amarillo cálido
  bajaBg: 'FFFEE2E2', bajaText: 'FF991B1B',     // De baja / Vencido / Crítico: Rojo suave
  alertaBg: 'FFFEF3C7', alertaText: 'FF92400E', // Mantenimiento / Regular: Ámbar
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
  // Convertir a string, remover caracteres de control ASCII (excepto saltos válidos) y recortar
  const str = String(valor)
    .replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
  return str || fallback;
};

/**
 * Aplica estilos limpios y estrictos a las cabeceras de columnas (Fila 5)
 */
function styleHeaderCell(cell) {
  cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  cell.border = {
    top: { style: 'thin', color: { argb: COLORS.borderDark } },
    bottom: { style: 'double', color: { argb: COLORS.headerBorderLime } },
    left: { style: 'thin', color: { argb: COLORS.borderDark } },
    right: { style: 'thin', color: { argb: COLORS.borderDark } },
  };
}

/**
 * Ajusta automáticamente el ancho de columnas en base al contenido
 */
function autoFitColumns(worksheet, minCol = 1, startRow = 5, margin = 4) {
  worksheet.columns.forEach((col) => {
    let maxLength = 0;
    col.eachCell({ includeEmpty: true }, (cell, rowNumber) => {
      if (rowNumber < startRow) return;
      let val = cell.value;
      if (typeof val === 'object' && val !== null && val.result !== undefined) {
        val = val.result;
      }
      if (val !== null && val !== undefined) {
        const strVal = String(val);
        if (strVal.length > maxLength) maxLength = strVal.length;
      }
    });
    const safeLength = Math.max(maxLength + margin, 12);
    col.width = safeLength;
  });
}

/**
 * Genera y descarga el Libro de Trabajo Maestro Multi-hoja institucional (SIGA FMO)
 * Estructura XML 100% limpia sin errores de recuperación en Excel:
 * - Nombres de hojas sanitizados (< 30 caracteres, sin caracteres prohibidos)
 * - Valores numéricos precalculados (sin fórmulas desalineadas o cadenas no resueltas)
 * - Rangos de celdas combinadas estrictos
 * - Tipado MIME exacto de salida
 * 
 * @param {Object} options - Parámetros opcionales para precarga o filtros
 */
export async function exportarLibroMaestroExcelFMO(options = {}) {
  // 1. Consulta paralela de datos de las 5 colecciones oficiales
  let [activosRaw, electronicaRaw, consumiblesRaw, prestamosRaw, mobiliarioRaw, papeleriaRaw] = await Promise.all([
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
  ]);

  const activos = Array.isArray(activosRaw) ? activosRaw : (activosRaw?.data || []);
  const electronica = Array.isArray(electronicaRaw) ? electronicaRaw : (electronicaRaw?.data || []);
  const consumibles = Array.isArray(consumiblesRaw) ? consumiblesRaw : (consumiblesRaw?.data || []);
  const prestamos = Array.isArray(prestamosRaw) ? prestamosRaw : (prestamosRaw?.data || []);
  const mobiliario = Array.isArray(mobiliarioRaw) ? mobiliarioRaw : (mobiliarioRaw?.data || []);
  const papeleria = Array.isArray(papeleriaRaw) ? papeleriaRaw : (papeleriaRaw?.data || []);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Fecha actual formateada
  const hoy = new Date();
  const dia = String(hoy.getDate()).padStart(2, '0');
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const anio = hoy.getFullYear();
  const fechaEmisionDDMMAAAA = `${dia}/${mes}/${anio}`;
  const fechaArchivoYYYYMMDD = `${anio}${mes}${dia}`;

  // Cálculos de métricas globales precalculadas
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
    return acc + Number(e.cantidad ?? 1);
  }, 0);

  const totalCantidadConsumibles = consumibles.reduce((acc, c) => {
    return acc + Number(c.disponible ?? c.quantity ?? 0);
  }, 0);

  const totalMinimoConsumibles = consumibles.reduce((acc, c) => {
    return acc + Number(c.minimo ?? c.minStock ?? 5);
  }, 0);

  const totalCantidadMobiliario = mobiliario.reduce((acc, m) => {
    return acc + Number(m.cantidad ?? m.disponible ?? 1);
  }, 0);

  const totalCantidadPapeleria = papeleria.reduce((acc, p) => {
    return acc + Number(p.disponible ?? p.quantity ?? 0);
  }, 0);

  const totalMinimoPapeleria = papeleria.reduce((acc, p) => {
    return acc + Number(p.minimo ?? p.minStock ?? 3);
  }, 0);

  const roboticaAlertas = consumibles.filter((c) => {
    const disp = Number(c.disponible ?? c.quantity ?? 0);
    const min = Number(c.minimo ?? c.minStock ?? 5);
    return disp <= min;
  });

  const papeleriaAlertas = papeleria.filter((p) => {
    const disp = Number(p.disponible ?? p.quantity ?? 0);
    const min = Number(p.minimo ?? p.minStock ?? 3);
    return disp <= min;
  });

  // Top 10 de materiales que requieren reabastecimiento urgente (Robótica y Papelería)
  const listaAlertas = [
    ...roboticaAlertas.map((c) => ({
      nombre: sanitizarCelda(c.material || c.name, 'Insumo Robótica'),
      tipo: 'Robótica / STEAM',
      disponible: Number(c.disponible ?? c.quantity ?? 0),
      minimo: Number(c.minimo ?? c.minStock ?? 5),
      diferencia: Number(c.disponible ?? c.quantity ?? 0) - Number(c.minimo ?? c.minStock ?? 5),
    })),
    ...papeleriaAlertas.map((p) => ({
      nombre: sanitizarCelda(p.material || p.name, 'Insumo Papelería'),
      tipo: 'Papelería / Didáctico',
      disponible: Number(p.disponible ?? p.quantity ?? 0),
      minimo: Number(p.minimo ?? p.minStock ?? 3),
      diferencia: Number(p.disponible ?? p.quantity ?? 0) - Number(p.minimo ?? p.minStock ?? 3),
    })),
  ].sort((a, b) => a.diferencia - b.diferencia).slice(0, 10);

  // Estados de conservación de Mobiliario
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

  // Consolidado de bienes por Sede institucional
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

  // =========================================================================
  // HOJA 1: "Resumen Ejecutivo"
  // =========================================================================
  const sheetResumen = workbook.addWorksheet('Resumen Ejecutivo', {
    views: [{ showGridLines: true }],
    properties: { tabColor: { argb: 'FF84CC16' } },
  });

  sheetResumen.getColumn(1).width = 4;   // Margen
  sheetResumen.getColumn(2).width = 38;  // Concepto / Nombre
  sheetResumen.getColumn(3).width = 22;  // Tipo / Detalle
  sheetResumen.getColumn(4).width = 16;  // Stock / Valor
  sheetResumen.getColumn(5).width = 16;  // Mínimo / Valor 2
  sheetResumen.getColumn(6).width = 18;  // Estado / Alerta

  // Título Banner (B2:F2)
  sheetResumen.mergeCells('B2:F2');
  const cellTitulo = sheetResumen.getCell('B2');
  cellTitulo.value = 'FUNDACIÓN MARINA ORTH - BALANCE CONSOLIDADO DE INVENTARIO';
  cellTitulo.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0B132B' } };
  cellTitulo.alignment = { horizontal: 'center', vertical: 'middle' };
  cellTitulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF84CC16' } };
  sheetResumen.getRow(2).height = 30;

  // Subtítulo (B3:F3)
  sheetResumen.mergeCells('B3:F3');
  const cellSub = sheetResumen.getCell('B3');
  cellSub.value = `Sistema SIGA | Reporte Oficial emitido el ${fechaEmisionDDMMAAAA} | Total Existencias: ${totalActivos + totalMobiliario + totalConsumibles + totalPapeleria} registros`;
  cellSub.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FFFFFFFF' } };
  cellSub.alignment = { horizontal: 'center', vertical: 'middle' };
  cellSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF65A30D' } };
  sheetResumen.getRow(3).height = 20;

  let rIdx = 5;

  const aplicarEstiloSeccion = (rowNum, titulo) => {
    sheetResumen.mergeCells(`B${rowNum}:F${rowNum}`);
    const c = sheetResumen.getCell(`B${rowNum}`);
    c.value = titulo;
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14532D' } };
    c.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    sheetResumen.getRow(rowNum).height = 24;
  };

  const aplicarFilaSubheader = (rowNum, valores) => {
    const row = sheetResumen.getRow(rowNum);
    valores.forEach((val, i) => {
      const c = row.getCell(i + 2);
      c.value = val;
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } };
      c.alignment = { horizontal: i >= 2 ? 'center' : 'left', vertical: 'middle' };
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.borderDark } },
        bottom: { style: 'thin', color: { argb: COLORS.borderDark } },
        left: { style: 'thin', color: { argb: COLORS.borderDark } },
        right: { style: 'thin', color: { argb: COLORS.borderDark } },
      };
    });
    row.height = 20;
  };

  // -------------------------------------------------------------------------
  // BLOQUE 1: BALANCE GENERAL DE EXISTENCIAS
  // -------------------------------------------------------------------------
  aplicarEstiloSeccion(rIdx, '1. BALANCE GENERAL DE EXISTENCIAS');
  rIdx++;
  aplicarFilaSubheader(rIdx, ['Categoría de Inventario', 'Tipo de Control', 'Total Registros', 'Disponibilidad', 'Estado Operativo']);
  rIdx++;

  const existenciasData = [
    ['Equipos Tecnológicos (Cómputo / Robótica)', 'Placa ACT-FMO / Serial', totalActivos, `${activos.filter(a => (a.estado||'').toLowerCase() === 'disponible').length} en bodega`, 'Operativo'],
    ['Equipos de Electrónica & Instrumentación', 'Placa ELE-FMO / Serial', totalElectronica, `${electronica.filter(e => (e.estado||'').toLowerCase() === 'disponible').length} en bodega`, 'Reutilizable'],
    ['Consumibles de Robótica STEAM', 'Código Rob-XXXX', totalConsumibles, `${roboticaAlertas.length} en alerta`, roboticaAlertas.length > 0 ? 'Reabastecer' : 'Óptimo'],
    ['Referencias de Papelería e Insumos', 'Código Pape-XXXX', totalPapeleria, `${papeleriaAlertas.length} en alerta`, papeleriaAlertas.length > 0 ? 'Reabastecer' : 'Óptimo'],
    ['Mobiliario y Enseres de Sedes', 'Placa MOB-XXXX', totalMobiliario, `${mobiliario.filter(m => (m.estado||'').toLowerCase() === 'bueno' || (m.estado_conservacion||'').toLowerCase() === 'bueno').length} operativos`, 'Dotación'],
  ];

  existenciasData.forEach((rowVals, idx) => {
    const row = sheetResumen.getRow(rIdx);
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF7FEE7';
    rowVals.forEach((val, cIdx) => {
      const c = row.getCell(cIdx + 2);
      c.value = val;
      c.font = { name: 'Calibri', size: 10, bold: cIdx === 0 || cIdx === 2, color: { argb: COLORS.textPrimary } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c.alignment = { horizontal: cIdx >= 2 ? 'center' : 'left', vertical: 'middle' };
      c.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };
    });
    row.height = 20;
    rIdx++;
  });

  rIdx++;

  // -------------------------------------------------------------------------
  // BLOQUE 2: SEMÁFORO Y ALERTAS DE STOCK MÍNIMO
  // -------------------------------------------------------------------------
  aplicarEstiloSeccion(rIdx, '2. SEMÁFORO Y ALERTAS DE STOCK MÍNIMO (REABASTECIMIENTO)');
  rIdx++;
  
  const rowSem = sheetResumen.getRow(rIdx);
  sheetResumen.mergeCells(`B${rIdx}:C${rIdx}`);
  rowSem.getCell(2).value = `Insumos de Robótica con Stock Bajo (≤ Mínimo): ${roboticaAlertas.length}`;
  rowSem.getCell(2).font = { name: 'Calibri', size: 10, bold: true, color: { argb: roboticaAlertas.length > 0 ? 'FF991B1B' : 'FF166534' } };
  rowSem.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: roboticaAlertas.length > 0 ? 'FFFEE2E2' : 'FFDCFCE7' } };
  rowSem.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };

  sheetResumen.mergeCells(`D${rIdx}:F${rIdx}`);
  rowSem.getCell(4).value = `Insumos de Papelería con Stock Bajo (≤ Mínimo): ${papeleriaAlertas.length}`;
  rowSem.getCell(4).font = { name: 'Calibri', size: 10, bold: true, color: { argb: papeleriaAlertas.length > 0 ? 'FF991B1B' : 'FF166534' } };
  rowSem.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: papeleriaAlertas.length > 0 ? 'FFFEE2E2' : 'FFDCFCE7' } };
  rowSem.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
  rowSem.height = 22;
  rIdx++;

  aplicarFilaSubheader(rIdx, ['Top 10 Materiales que Requieren Reabastecimiento Urgente', 'Tipo de Insumo', 'Stock Actual', 'Mínimo Requerido', 'Estado Alerta']);
  rIdx++;

  if (listaAlertas.length === 0) {
    const row = sheetResumen.getRow(rIdx);
    sheetResumen.mergeCells(`B${rIdx}:F${rIdx}`);
    row.getCell(2).value = '✅ Todos los insumos de Robótica y Papelería se encuentran por encima del umbral mínimo de seguridad.';
    row.getCell(2).font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF166534' } };
    row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
    row.height = 20;
    rIdx++;
  } else {
    listaAlertas.forEach((item, idx) => {
      const row = sheetResumen.getRow(rIdx);
      const rowVals = [item.nombre, item.tipo, item.disponible, item.minimo, 'CRÍTICO'];
      rowVals.forEach((val, cIdx) => {
        const c = row.getCell(cIdx + 2);
        c.value = val;
        c.font = { name: 'Calibri', size: 10, bold: cIdx === 2 || cIdx === 4, color: cIdx === 4 ? { argb: 'FF991B1B' } : { argb: COLORS.textPrimary } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cIdx === 4 ? 'FFFEE2E2' : (idx % 2 === 0 ? 'FFFFFFFF' : 'FFF7FEE7') } };
        c.alignment = { horizontal: cIdx >= 2 ? 'center' : 'left', vertical: 'middle' };
        c.border = {
          top: { style: 'thin', color: { argb: COLORS.borderLight } },
          bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
          left: { style: 'thin', color: { argb: COLORS.borderLight } },
          right: { style: 'thin', color: { argb: COLORS.borderLight } },
        };
      });
      row.height = 19;
      rIdx++;
    });
  }

  rIdx++;

  // -------------------------------------------------------------------------
  // BLOQUE 3: ESTADO FÍSICO Y DISTRIBUCIÓN
  // -------------------------------------------------------------------------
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
    const bg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF7FEE7';

    // Col B y C: Mobiliario
    row.getCell(2).value = est.label;
    row.getCell(2).font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(3).value = est.val;
    row.getCell(3).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
    row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(3).alignment = { horizontal: 'center' };

    // Col D, E y F: Sedes
    row.getCell(4).value = s.sede;
    row.getCell(4).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
    row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };

    row.getCell(5).value = `${s.eq} equipos`;
    row.getCell(5).font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(5).alignment = { horizontal: 'center' };

    row.getCell(6).value = `${s.mob} muebles`;
    row.getCell(6).font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
    row.getCell(6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    row.getCell(6).alignment = { horizontal: 'center' };

    for (let c = 2; c <= 6; c++) {
      row.getCell(c).border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };
    }
    row.height = 20;
    rIdx++;
  }

  // =========================================================================
  // HOJA 2: "Activos Tecnologicos"
  // =========================================================================
  const wsActivos = workbook.addWorksheet('Activos Tecnologicos', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: COLORS.limePrimary } },
  });

  wsActivos.mergeCells('A1:L1');
  const aT1 = wsActivos.getCell('A1');
  aT1.value = 'FUNDACIÓN MARINA ORTH - REPORTE DE ACTIVOS TECNOLÓGICOS';
  aT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  aT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  aT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsActivos.getRow(1).height = 28;

  wsActivos.mergeCells('A2:L2');
  const aT2 = wsActivos.getCell('A2');
  aT2.value = `Catálogo Maestro de Equipos y Cómputo - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${activos.length} activos`;
  aT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  aT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  aT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsActivos.getRow(2).height = 20;

  wsActivos.mergeCells('A3:L3');
  const aT3 = wsActivos.getCell('A3');
  aT3.value = '';
  aT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsActivos.getRow(3).height = 4;
  wsActivos.getRow(4).height = 8;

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
  headerActRow.eachCell(styleHeaderCell);

  let rAIdx = 6;
  activos.forEach((a, idx) => {
    const isEven = idx % 2 === 0;
    const bg = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

    const placa = sanitizarCelda(a.placa || a.code || a.id, 'S/P');
    const nombre = sanitizarCelda(a.nombre || a.name || a.material, 'Equipo Tecnológico');
    const categoria = sanitizarCelda(a.categoria || a.category, 'Tecnología');
    const marca = sanitizarCelda(a.marca || a.brand, '—');
    const modelo = sanitizarCelda(a.modelo || a.model, '—');
    const serial = sanitizarCelda(a.serial || a.serialNumber, '—');
    const sede = sanitizarCelda(a.sede || a.ubicacion || a.location, 'Medellín');
    const responsable = sanitizarCelda(a.responsable || a.custodio || a.assignedTo, 'Bodega Central');
    const estado = sanitizarCelda(a.estado, 'Disponible');
    const condicion = sanitizarCelda(a.condicion, 'Buen Estado');
    const valor = Number(a.valor_unitario ?? a.valor_compra ?? a.precio ?? 0);

    const enContabilidad = a.en_contabilidad ? 'Sí' : 'No';

    const row = wsActivos.addRow([
      placa,
      nombre,
      categoria,
      marca,
      modelo,
      serial,
      sede,
      responsable,
      estado,
      condicion,
      valor,
      enContabilidad,
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsActivosDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };

      if (colNumber === 1) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      }

      if (colNumber === 11) {
        cell.numFmt = '"$"#,##0.00';
      }

      if (colNumber === 9) {
        const est = String(cell.value || '').toLowerCase().trim();
        if (est === 'disponible') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.dispBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.dispText } };
        } else if (est.includes('campo') || est === 'prestado') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.campoBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.campoText } };
        } else if (est.includes('baja')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.bajaBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bajaText } };
        } else if (est.includes('mantenimiento') || est.includes('repar')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.alertaBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.alertaText } };
        }
      }
    });

    rAIdx++;
  });

  // Fila Total Activos con valor precalculado
  const totActRow = wsActivos.getRow(rAIdx);
  totActRow.getCell(1).value = 'TOTAL:';
  totActRow.getCell(2).value = `${activos.length} activos inventariados`;
  totActRow.getCell(11).value = totalValorActivos;
  totActRow.getCell(11).numFmt = '"$"#,##0.00';
  totActRow.height = 24;

  totActRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
    cell.alignment = { horizontal: colNumber === 11 ? 'right' : 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'medium', color: { argb: COLORS.limePrimary } },
    };
  });

  if (rAIdx > 6) {
    wsActivos.autoFilter = `A5:L${rAIdx - 1}`;
  }
  autoFitColumns(wsActivos, 1, 5, 4);

  // =========================================================================
  // HOJA: "Equipos de Electronica"
  // =========================================================================
  const wsElectronica = workbook.addWorksheet('Equipos de Electronica', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: 'FF2CACD0' } },
  });

  wsElectronica.mergeCells('A1:O1');
  const eT1 = wsElectronica.getCell('A1');
  eT1.value = 'FUNDACIÓN MARINA ORTH - EQUIPOS DE ELECTRÓNICA & INSTRUMENTACIÓN';
  eT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  eT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  eT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsElectronica.getRow(1).height = 28;

  wsElectronica.mergeCells('A2:O2');
  const eT2 = wsElectronica.getCell('A2');
  eT2.value = `Instrumentación, Herramientas y Placas Reutilizables - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${electronica.length} equipos`;
  eT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  eT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  eT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsElectronica.getRow(2).height = 20;

  wsElectronica.mergeCells('A3:O3');
  const eT3 = wsElectronica.getCell('A3');
  eT3.value = '';
  eT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsElectronica.getRow(3).height = 4;
  wsElectronica.getRow(4).height = 8;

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
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF013A52' } };
    cell.alignment = { horizontal: colsElectronicaDef[colNumber - 1]?.align || 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.borderDark } },
      bottom: { style: 'medium', color: { argb: COLORS.borderDark } },
      left: { style: 'thin', color: { argb: COLORS.borderDark } },
      right: { style: 'thin', color: { argb: COLORS.borderDark } },
    };
  });

  let rEIdx = 6;
  electronica.forEach((e, idx) => {
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    const row = wsElectronica.addRow([
      sanitizarCelda(e.placa || e.code || e.id, 'ELE-FMO-000'),
      sanitizarCelda(e.nombre || e.material || e.name, 'Equipo de Electrónica'),
      sanitizarCelda(e.subcategoria || e.categoria, 'Instrumentación'),
      sanitizarCelda(e.marca, '—'),
      sanitizarCelda(e.modelo, '—'),
      sanitizarCelda(e.serial, '—'),
      (e.cantidad !== undefined && e.cantidad !== null && e.cantidad !== '' && Number.isFinite(Number(e.cantidad))
        ? Math.max(0, Number(e.cantidad))
        : 1),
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
    row.eachCell((cell, colNumber) => {
      const colDef = colsElectronicaDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef?.align || 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };
      if (colDef?.key === 'valor') {
        cell.numFmt = '"$"#,##0';
      }
    });
    rEIdx++;
  });

  const totEleRow = wsElectronica.getRow(rEIdx);
  totEleRow.getCell(1).value = 'TOTAL:';
  totEleRow.getCell(2).value = `${electronica.length} equipos de electrónica registrados`;
  totEleRow.getCell(7).value = electronica.reduce((acc, e) => acc + (Number(e.cantidad) || 1), 0);
  totEleRow.getCell(14).value = totalValorElectronica;
  totEleRow.getCell(14).numFmt = '"$"#,##0';
  totEleRow.height = 24;
  totEleRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.titleDark } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.borderDark } },
      bottom: { style: 'medium', color: { argb: COLORS.borderDark } },
      left: { style: 'thin', color: { argb: COLORS.borderDark } },
      right: { style: 'thin', color: { argb: COLORS.borderDark } },
    };
  });
  rEIdx++;

  if (rEIdx > 7) {
    wsElectronica.autoFilter = `A5:O${rEIdx - 2}`;
  }
  autoFitColumns(wsElectronica, 1, 5, 4);

  // =========================================================================
  // HOJA 3: "Robotica y Consumibles"
  // =========================================================================
  const wsConsumibles = workbook.addWorksheet('Robotica y Consumibles', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: COLORS.limePrimary } },
  });

  wsConsumibles.mergeCells('A1:I1');
  const cT1 = wsConsumibles.getCell('A1');
  cT1.value = 'FUNDACIÓN MARINA ORTH - MATERIALES Y CONSUMIBLES DE ROBÓTICA';
  cT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  cT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  cT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsConsumibles.getRow(1).height = 28;

  wsConsumibles.mergeCells('A2:I2');
  const cT2 = wsConsumibles.getCell('A2');
  cT2.value = `Control de Insumos y Stock en Bodega - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${consumibles.length} ítems`;
  cT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  cT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  cT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsConsumibles.getRow(2).height = 20;

  wsConsumibles.mergeCells('A3:I3');
  const cT3 = wsConsumibles.getCell('A3');
  cT3.value = '';
  cT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsConsumibles.getRow(3).height = 4;
  wsConsumibles.getRow(4).height = 8;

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
  headerConsRow.eachCell(styleHeaderCell);

  let rCIdx = 6;
  consumibles.forEach((c, idx) => {
    const isEven = idx % 2 === 0;
    const bg = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

    const idCod = sanitizarCelda(c.id, `Rob${String(idx + 1).padStart(4, '0')}`);
    const material = sanitizarCelda(c.material || c.name, 'Insumo');
    const categoria = sanitizarCelda(c.categoria || c.category, 'Robótica');
    const disp = Number(c.disponible ?? c.quantity ?? 0);
    const min = Number(c.minimo ?? c.minStock ?? 5);
    const condicion = sanitizarCelda(c.condicion, 'Nuevo');
    const estado = sanitizarCelda(c.estado, 'Bueno');
    const ubicacion = sanitizarCelda(c.ubicacion || c.location, 'Oficina FMO');
    const observaciones = sanitizarCelda(c.observaciones || c.descripcion || c.description, '—');
    const esAlerta = disp <= min;

    const row = wsConsumibles.addRow([
      idCod,
      material,
      categoria,
      disp,
      min,
      condicion,
      estado,
      ubicacion,
      observaciones,
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsConsumiblesDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };

      if (colNumber === 1) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      }

      if (colNumber === 4 && esAlerta) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
        cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFB91C1C' } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFF87171' } },
          bottom: { style: 'thin', color: { argb: 'FFF87171' } },
          left: { style: 'thin', color: { argb: 'FFF87171' } },
          right: { style: 'thin', color: { argb: 'FFF87171' } },
        };
      }
    });

    rCIdx++;
  });

  // Fila Total Consumibles con valores precalculados
  const totConsRow = wsConsumibles.getRow(rCIdx);
  totConsRow.getCell(1).value = 'TOTAL:';
  totConsRow.getCell(2).value = `${consumibles.length} tipos de materiales`;
  totConsRow.getCell(4).value = totalCantidadConsumibles;
  totConsRow.getCell(5).value = totalMinimoConsumibles;
  totConsRow.height = 24;

  totConsRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'medium', color: { argb: COLORS.limePrimary } },
    };
  });

  if (rCIdx > 6) {
    wsConsumibles.autoFilter = `A5:I${rCIdx - 1}`;
  }
  autoFitColumns(wsConsumibles, 1, 5, 4);

  // =========================================================================
  // HOJA 4: "Mobiliario y Enseres" (Nombre sanitizado sin caracteres especiales)
  // =========================================================================
  const wsMobiliario = workbook.addWorksheet('Mobiliario y Enseres', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: COLORS.limePrimary } },
  });

  wsMobiliario.mergeCells('A1:N1');
  const mT1 = wsMobiliario.getCell('A1');
  mT1.value = 'FUNDACIÓN MARINA ORTH - INVENTARIO DE MOBILIARIO Y ENSERES';
  mT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  mT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  mT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsMobiliario.getRow(1).height = 28;

  wsMobiliario.mergeCells('A2:N2');
  const mT2 = wsMobiliario.getCell('A2');
  mT2.value = `Dotación, Mesas de Robótica y Sillería - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${mobiliario.length} muebles`;
  mT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  mT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  mT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsMobiliario.getRow(2).height = 20;

  wsMobiliario.mergeCells('A3:N3');
  const mT3 = wsMobiliario.getCell('A3');
  mT3.value = '';
  mT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsMobiliario.getRow(3).height = 4;
  wsMobiliario.getRow(4).height = 8;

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
  headerMobRow.eachCell(styleHeaderCell);

  let rMIdx = 6;
  mobiliario.forEach((m, idx) => {
    const isEven = idx % 2 === 0;
    const bg = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

    const placa = sanitizarCelda(m.placa || m.code || m.id, 'S/P');
    const nombre = sanitizarCelda(m.nombre || m.name || m.material, 'Mobiliario');
    const categoria = sanitizarCelda(m.categoria || m.subcategoria || m.category, 'Mesas y Escritorios');
    const sede = sanitizarCelda(m.sede || m.ubicacion, 'Medellín');
    const ubicacionEsp = sanitizarCelda(m.ubicacion_especifica || m.ubicacion_estante || m.espacio, '—');
    const material = sanitizarCelda(m.material, '—');
    const color = sanitizarCelda(m.color, '—');
    const dimensiones = sanitizarCelda(m.dimensiones, '—');
    const estado = sanitizarCelda(m.estado_conservacion || m.estado || m.condicion, 'Bueno');
    const cantidad = Number(m.cantidad ?? m.disponible ?? 1);
    const fechaAdq = m.fecha_adquisicion ? String(m.fecha_adquisicion).split('T')[0] : '—';
    const proveedor = sanitizarCelda(m.proveedor_origen || m.proveedor || m.origen, '—');
    const obs = sanitizarCelda(m.observaciones || m.descripcion, '—');

    const enContabilidad = m.en_contabilidad ? 'Sí' : 'No';

    const row = wsMobiliario.addRow([
      placa,
      nombre,
      categoria,
      sede,
      ubicacionEsp,
      material,
      color,
      dimensiones,
      estado,
      cantidad,
      fechaAdq,
      proveedor,
      obs,
      enContabilidad,
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsMobiliarioDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };

      if (colNumber === 1) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      }

      if (colNumber === 9) {
        const estStr = String(cell.value || '').toLowerCase();
        if (estStr.includes('excelente') || estStr.includes('nuevo')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.dispBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.dispText } };
        } else if (estStr.includes('bueno')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.dispBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.dispText } };
        } else if (estStr.includes('regular')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.alertaBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.alertaText } };
        } else if (estStr.includes('malo') || estStr.includes('baja')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.bajaBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bajaText } };
        }
      }
    });

    rMIdx++;
  });

  // Fila Total Mobiliario con valor precalculado
  const totMobRow = wsMobiliario.getRow(rMIdx);
  totMobRow.getCell(1).value = 'TOTAL:';
  totMobRow.getCell(2).value = `${mobiliario.length} muebles registrados`;
  totMobRow.getCell(10).value = totalCantidadMobiliario;
  totMobRow.height = 24;

  totMobRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'medium', color: { argb: COLORS.limePrimary } },
    };
  });

  if (rMIdx > 6) {
    wsMobiliario.autoFilter = `A5:N${rMIdx - 1}`;
  }
  autoFitColumns(wsMobiliario, 1, 5, 4);

  // =========================================================================
  // HOJA 5: "Papeleria e Insumos" (Nombre sanitizado sin caracteres especiales)
  // =========================================================================
  const wsPapeleria = workbook.addWorksheet('Papeleria e Insumos', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: COLORS.limePrimary } },
  });

  wsPapeleria.mergeCells('A1:H1');
  const paT1 = wsPapeleria.getCell('A1');
  paT1.value = 'FUNDACIÓN MARINA ORTH - INVENTARIO DE PAPELERÍA E INSUMOS EDUCATIVOS';
  paT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  paT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  paT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsPapeleria.getRow(1).height = 28;

  wsPapeleria.mergeCells('A2:H2');
  const paT2 = wsPapeleria.getCell('A2');
  paT2.value = `Control de Insumos Pedagógicos y Oficina - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${papeleria.length} referencias`;
  paT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  paT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  paT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsPapeleria.getRow(2).height = 20;

  wsPapeleria.mergeCells('A3:H3');
  const paT3 = wsPapeleria.getCell('A3');
  paT3.value = '';
  paT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsPapeleria.getRow(3).height = 4;
  wsPapeleria.getRow(4).height = 8;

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
  headerPapRow.eachCell(styleHeaderCell);

  let rPaIdx = 6;
  papeleria.forEach((p, idx) => {
    const isEven = idx % 2 === 0;
    const bg = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

    const idCod = sanitizarCelda(p.id, `Pape${String(idx + 1).padStart(4, '0')}`);
    const material = sanitizarCelda(p.material || p.name, 'Insumo Papelería');
    const categoria = sanitizarCelda(p.categoria || p.category, 'Papelería');
    const sede = sanitizarCelda(p.sede || p.ubicacion_sede, 'Medellín');
    const disp = Number(p.disponible ?? p.quantity ?? 0);
    const min = Number(p.minimo ?? p.minStock ?? 3);
    const estadoAlerta = disp <= min ? 'CRÍTICO' : 'NORMAL';
    const ubicacion = sanitizarCelda(p.ubicacion_estante || p.caja || p.ubicacion || p.location, 'Bodega General');

    const row = wsPapeleria.addRow([
      idCod,
      material,
      categoria,
      sede,
      disp,
      min,
      estadoAlerta,
      ubicacion,
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsPapeleriaDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };

      if (colNumber === 1) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      }

      if (colNumber === 7) {
        if (estadoAlerta === 'CRÍTICO') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.dispBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.dispText } };
        }
      }
    });

    rPaIdx++;
  });

  // Fila Total Papelería con valores precalculados
  const totPapRow = wsPapeleria.getRow(rPaIdx);
  totPapRow.getCell(1).value = 'TOTAL:';
  totPapRow.getCell(2).value = `${papeleria.length} referencias inventariadas`;
  totPapRow.getCell(5).value = totalCantidadPapeleria;
  totPapRow.getCell(6).value = totalMinimoPapeleria;
  totPapRow.height = 24;

  totPapRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'medium', color: { argb: COLORS.limePrimary } },
    };
  });

  if (rPaIdx > 6) {
    wsPapeleria.autoFilter = `A5:H${rPaIdx - 1}`;
  }
  autoFitColumns(wsPapeleria, 1, 5, 4);

  // =========================================================================
  // HOJA 6: "Prestamos y Asignaciones"
  // =========================================================================
  const wsPrestamos = workbook.addWorksheet('Prestamos y Asignaciones', {
    pageSetup: { orientation: 'landscape', paperSize: 9 },
    views: [{ state: 'frozen', ySplit: 5 }],
    properties: { tabColor: { argb: COLORS.limePrimary } },
  });

  wsPrestamos.mergeCells('A1:G1');
  const pT1 = wsPrestamos.getCell('A1');
  pT1.value = 'FUNDACIÓN MARINA ORTH - CONTROL DE PRÉSTAMOS Y ASIGNACIONES';
  pT1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: COLORS.titleDark } };
  pT1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limePrimary } };
  pT1.alignment = { horizontal: 'center', vertical: 'middle' };
  wsPrestamos.getRow(1).height = 28;

  wsPrestamos.mergeCells('A2:G2');
  const pT2 = wsPrestamos.getCell('A2');
  pT2.value = `Trazabilidad de Custodias y Equipos en Campo - Emisión: ${fechaEmisionDDMMAAAA} | Total: ${prestamos.length} registros`;
  pT2.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.white } };
  pT2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeMedium } };
  pT2.alignment = { horizontal: 'center', vertical: 'middle' };
  wsPrestamos.getRow(2).height = 20;

  wsPrestamos.mergeCells('A3:G3');
  const pT3 = wsPrestamos.getCell('A3');
  pT3.value = '';
  pT3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.limeLight } };
  wsPrestamos.getRow(3).height = 4;
  wsPrestamos.getRow(4).height = 8;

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
  headerPresRow.eachCell(styleHeaderCell);

  let rPIdx = 6;
  prestamos.forEach((p, idx) => {
    const isEven = idx % 2 === 0;
    const bg = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

    const idPrestamo = p.id ? `PR-${String(p.id).padStart(4, '0')}` : `PR-${idx + 1}`;
    const solicitante = sanitizarCelda(p.solicitante || p.person, 'Formador FMO');
    const sede = sanitizarCelda(p.sede, 'Medellín');
    const placa = sanitizarCelda(p.placa_activo || (p.unitCodes ? p.unitCodes.join(', ') : 'S/P'), 'S/P');
    const nomActivo = sanitizarCelda(p.nombre_activo || p.itemName, '');
    const activoFull = nomActivo ? `[${placa}] ${nomActivo}` : placa;
    const fSalida = p.fecha_salida ? String(p.fecha_salida).split('T')[0] : sanitizarCelda(p.date, '—');
    const fDevolucion = p.fecha_devolucion_esperada ? String(p.fecha_devolucion_esperada).split('T')[0] : sanitizarCelda(p.expectedReturn, 'Sin fecha pactada');
    const estado = sanitizarCelda(p.estado || (p.status === 'devuelto' ? 'Devuelto' : 'En campo'), 'En campo');

    const row = wsPrestamos.addRow([
      idPrestamo,
      solicitante,
      sede,
      activoFull,
      fSalida,
      fDevolucion,
      estado,
    ]);

    row.height = 22;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = colsPrestamosDef[colNumber - 1];
      cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { horizontal: colDef ? colDef.align : 'left', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin', color: { argb: COLORS.borderLight } },
        bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
        left: { style: 'thin', color: { argb: COLORS.borderLight } },
        right: { style: 'thin', color: { argb: COLORS.borderLight } },
      };

      if (colNumber === 1) {
        cell.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: COLORS.textPrimary } };
      }

      if (colNumber === 7) {
        const est = String(cell.value || '').toLowerCase().trim();
        if (est === 'devuelto' || est === 'completado') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.dispBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.dispText } };
        } else if (est.includes('campo') || est === 'activo' || est === 'prestado') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.campoBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.campoText } };
        } else if (est.includes('vencid') || est.includes('mora')) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.bajaBg } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.bajaText } };
        }
      }
    });

    rPIdx++;
  });

  // Fila Total Préstamos con valor precalculado
  const totPresRow = wsPrestamos.getRow(rPIdx);
  totPresRow.getCell(1).value = 'TOTAL:';
  totPresRow.getCell(2).value = `${prestamos.length} asignaciones gestionadas`;
  totPresRow.height = 24;

  totPresRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'medium', color: { argb: COLORS.limePrimary } },
    };
  });

  if (rPIdx > 6) {
    wsPrestamos.autoFilter = `A5:G${rPIdx - 1}`;
  }
  autoFitColumns(wsPrestamos, 1, 5, 4);

  // =========================================================================
  // 5. AJUSTE SEGURO DEL BUFFER Y DESCARGA
  // =========================================================================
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
 * =========================================================================
 * 6. EXPORTACIÓN ESPECÍFICA: BANDEJA DE COMPRAS Y ADQUISICIONES STEAM
 * Genera un archivo Excel (.xlsx) estructurado con trazabilidad por solicitante,
 * enlaces de compra y cálculo de presupuesto estimado en COP.
 * =========================================================================
 */
export async function exportarComprasExcelFMO(compras = [], usuarioFiltro = null) {
  let itemsAExportar = Array.isArray(compras) ? compras : [];

  // Si no se pasaron elementos o viene vacío, intentar cargar desde el backend autenticado
  if (itemsAExportar.length === 0) {
    try {
      const { inventoryApi } = await import('./inventoryApi');
      const data = await inventoryApi.getSolicitudesCompra();
      if (Array.isArray(data)) {
        itemsAExportar = data;
      }
    } catch (_) {}
  }

  // Filtrar por usuario específico si está definido y no es "TODOS"
  if (usuarioFiltro && usuarioFiltro !== 'TODOS') {
    const uNorm = String(usuarioFiltro).toLowerCase().trim();
    itemsAExportar = itemsAExportar.filter((s) => {
      const nom = String(s.usuario_nombre || s.items?.[0]?.usuario_nombre || '').toLowerCase().trim();
      return nom === uNorm || nom.includes(uNorm);
    });
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA FMO';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Compras y Adquisiciones', {
    views: [{ showGridLines: true }],
  });

  // 1. BANNER INSTITUCIONAL (Filas 1 y 2)
  ws.mergeCells('A1:L1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'FUNDACIÓN MARINA ORTH — SISTEMA DE GESTIÓN Y ADQUISICIONES STEAM (SIGA)';
  titleCell.font = { name: 'Calibri', size: 12.5, bold: true, color: { argb: COLORS.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerGreenDark } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 28;

  ws.mergeCells('A2:L2');
  const subtitleCell = ws.getCell('A2');
  const ahora = new Date();
  const fechaStr = ahora.toLocaleDateString('es-CO');
  const horaStr = ahora.toLocaleTimeString('es-CO');
  const filtroTexto = usuarioFiltro && usuarioFiltro !== 'TODOS'
    ? ` · Filtrado para el solicitante: ${usuarioFiltro}`
    : ' · Consolidado General de Todas las Solicitudes';
  subtitleCell.value = `REPORTE OFICIAL DE SUGERENCIAS DE COMPRA${filtroTexto} · Generado el ${fechaStr} a las ${horaStr}`;
  subtitleCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: COLORS.textPrimary } };
  subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraOdd } };
  subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 20;

  // Espaciador
  ws.getRow(3).height = 8;

  // 2. CABECERAS DE COLUMNAS (Fila 4)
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
    styleHeaderCell(cell);
  });

  // 3. REGISTROS DE COMPRA (Fila 5 en adelante)
  let rIdx = 5;
  let totalPresupuestoGeneral = 0;
  let totalUnidadesGeneral = 0;

  itemsAExportar.forEach((sol) => {
    // Si la solicitud contiene array de ítems o es registro plano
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
      const cantidad = Number(it.cantidad) || Number(sol.cantidad) || 1;
      const precioUnit = Number(it.precio_estimado) || Number(sol.precio_estimado) || 0;
      const subtotal = cantidad * precioUnit;
      const urlCompra = String(it.url_compra || it.url || sol.url_compra || '').trim();
      const fRad = sol.creado_en || sol.fecha_radicado || sol.created_at || '';
      const fReq = sol.fecha_requerida || sol.fecha_devolucion_estimada || '';
      const estado = sol.estado || it.estado || 'PENDIENTE';
      const justificacion = sol.justificacion || sol.motivo || it.justificacion || '';

      totalUnidadesGeneral += cantidad;
      totalPresupuestoGeneral += subtotal;

      const isEven = rIdx % 2 === 0;
      const bgArgb = isEven ? COLORS.zebraEven : COLORS.zebraOdd;

      // Valores en celdas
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

      // Aplicar estilos base a cada celda
      for (let c = 1; c <= 12; c++) {
        const cell = row.getCell(c);
        cell.font = { name: 'Calibri', size: 10, color: { argb: COLORS.textPrimary } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        cell.border = {
          top: { style: 'thin', color: { argb: COLORS.borderLight } },
          bottom: { style: 'thin', color: { argb: COLORS.borderLight } },
          left: { style: 'thin', color: { argb: COLORS.borderLight } },
          right: { style: 'thin', color: { argb: COLORS.borderLight } },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }

      // Alineación y tipado específico
      row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textPrimary } };
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(5).numFmt = '#,##0';
      row.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(6).numFmt = '"$"#,##0';
      row.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(7).numFmt = '"$"#,##0';
      row.getCell(8).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF15803D' }, underline: true };
      row.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(10).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(11).alignment = { vertical: 'middle', horizontal: 'center' };

      rIdx++;
    });
  });

  // 4. FILA DE TOTALES GENERALES
  const totalRow = ws.getRow(rIdx);
  totalRow.height = 26;
  totalRow.getCell(4).value = 'TOTALES GENERALES:';
  totalRow.getCell(4).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.headerGreenDark } };
  totalRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };

  totalRow.getCell(5).value = totalUnidadesGeneral;
  totalRow.getCell(5).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.headerGreenDark } };
  totalRow.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };
  totalRow.getCell(5).numFmt = '#,##0';

  totalRow.getCell(7).value = totalPresupuestoGeneral;
  totalRow.getCell(7).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: COLORS.headerGreenDark } };
  totalRow.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };
  totalRow.getCell(7).numFmt = '"$"#,##0';

  for (let c = 1; c <= 12; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.zebraOdd } };
    cell.border = {
      top: { style: 'medium', color: { argb: COLORS.limePrimary } },
      bottom: { style: 'double', color: { argb: COLORS.limePrimary } },
    };
  }

  // 5. AUTOFILTROS Y AUTO-AJUSTE DE ANCHOS
  if (rIdx > 5) {
    ws.autoFilter = `A4:L${rIdx - 1}`;
  }
  autoFitColumns(ws, 1, 4, 3);

  // 6. GENERAR Y DESCARGAR BUFFER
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
 * Exporta la bitácora completa de historial y movimientos a un archivo Excel (.xlsx)
 * con diseño corporativo oficial de la Fundación Marina Orth.
 * @param {Array} movimientos - Lista de movimientos / auditoría
 */
export async function exportarHistorialExcelFMO(movimientos = []) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Fundación Marina Orth - SIGA FMO';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Historial de Movimientos', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
    views: [{ showGridLines: true }],
  });

  // 1. BANNER INSTITUCIONAL
  ws.mergeCells('A1:K1');
  const bannerCell = ws.getCell('A1');
  bannerCell.value = 'FUNDACIÓN MARINA ORTH — BITÁCORA GENERAL DE AUDITORÍA Y MOVIMIENTOS HISTÓRICOS';
  bannerCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: COLORS.white } };
  bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF013A52' } };
  bannerCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(1).height = 30;

  // Subtítulo con metadata
  ws.mergeCells('A2:K2');
  const subCell = ws.getCell('A2');
  const hoyStr = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  subCell.value = `Generado el ${hoyStr} | Sistema Integrado de Gestión y Auditoría (SIGA-FMO) | Total de registros: ${movimientos.length}`;
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF64748B' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  ws.getRow(2).height = 18;

  // Espacio
  ws.getRow(3).height = 8;

  // 2. ENCABEZADOS DE COLUMNA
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
  headerRow.height = 24;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF013A52' } };
    cell.alignment = { vertical: 'middle', horizontal: idx === 0 || idx === 6 ? 'center' : 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FF84CC16' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  // 3. FILAS DE DATOS
  let rIdx = 5;
  (movimientos || []).forEach((m, idx) => {
    const row = ws.getRow(rIdx);
    row.height = 20;
    const isEven = idx % 2 === 0;
    const bgColor = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    // Parsear fecha y hora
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
    row.getCell(4).value = m.tipo || m.type || 'Movimiento';
    row.getCell(5).value = m.elemento || m.itemName || m.elemento_nombre || 'Material / Registro';
    row.getCell(6).value = refLimpia || 'N/A';
    row.getCell(7).value = Number(m.cantidad || m.qty || 1);
    row.getCell(8).value = m.responsable || m.person || 'Administrador FMO';
    row.getCell(9).value = m.sede || 'Medellín';
    row.getCell(10).value = m.motivo || m.detalles || m.motive || '—';
    row.getCell(11).value = m.status || 'Cerrado';

    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 6 || c === 7 || c === 11 ? 'center' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }

    rIdx++;
  });

  // 4. AUTOFILTROS Y AUTO-AJUSTE
  if (rIdx > 5) {
    ws.autoFilter = `A4:K${rIdx - 1}`;
  }
  autoFitColumns(ws, 1, 4, 3);

  // 5. DESCARGAR EXCEL
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const fechaArch = new Date().toISOString().slice(0, 10);
  const nombreArchivo = `Historial_Movimientos_SIGA_FMO_${fechaArch}.xlsx`;
  saveAs(blob, nombreArchivo);
}

