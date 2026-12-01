#!/usr/bin/env node
/**
 * Script idempotente de carga limpia desde cero (SIGA-FMO Producción / Supabase)
 * Fuente única: SIGA_FMO_Carga_Limpia_v1.xlsx
 *
 * Uso:
 *   node backend/scripts/seed_from_zero.js
 *   node backend/scripts/seed_from_zero.js --dry-run
 *   node backend/scripts/seed_from_zero.js --file="C:/ruta/a/SIGA_FMO_Carga_Limpia_v1.xlsx"
 *   DATABASE_URL="postgresql://..." node backend/scripts/seed_from_zero.js
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import dns from 'dns';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import JSZip from 'jszip';
import pkg from 'pg';

const { Client } = pkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

// Preferir DNS públicos si hay restricciones de resolución local
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Ignorar si no está permitido
}

// Cargar variables de entorno posibles (sin sobrescribir las ya inyectadas por CLI/Render)
for (const envPath of [
  path.join(REPO_ROOT, 'server', '.env'),
  path.join(REPO_ROOT, 'backend', '.env'),
  path.join(REPO_ROOT, '.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

const EXPECTED_COUNTS = {
  perfiles: 28,
  activos: 178,
  equipos_electronica: 34,
  consumibles: 110,
  mobiliario: 43,
  prestamos: 15,
};

const OPERATIONAL_TABLES_TRUNCATE_ORDER = [
  'historial_movimientos',
  'historial',
  'entregas_consumibles',
  'remisiones_consumibles',
  'items_solicitud',
  'solicitudes_inventario',
  'solicitudes_compra',
  'prestamos',
  'activos',
  'equipos_electronica',
  'consumibles',
  'papeleria',
  'mobiliario',
  'perfiles',
];

const TABLES_TO_INSPECT = [
  'perfiles',
  'activos',
  'equipos_electronica',
  'consumibles',
  'mobiliario',
  'prestamos',
  'sedes',
  'proyectos_steam',
];

// =============================================================================
// UTILIDADES DE PARSEO XLSX (vía JSZip - inmune a dibujos/anchors de resumen)
// =============================================================================
const decodeXmlEntities = (str) =>
  String(str || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

const colRefToIndex = (ref) => {
  const letters = (String(ref || 'A').match(/^[A-Z]+/i) || ['A'])[0].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
};

const getXmlAttr = (attrsStr, attrName) => {
  const match = String(attrsStr || '').match(new RegExp(`(?:^|\\s)${attrName}="([^"]*)"`));
  return match ? match[1] : '';
};

const excelSerialToIsoDate = (serial) => {
  const num = Number(serial);
  if (!Number.isFinite(num) || num < 20000 || num > 80000) return null;
  const utcDays = Math.floor(num - 25569);
  const d = new Date(utcDays * 86400 * 1000);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

async function readWorkbookSheets(xlsxPath) {
  if (!fs.existsSync(xlsxPath)) {
    throw new Error(`No se encontró el archivo Excel fuente: ${xlsxPath}`);
  }
  const buffer = fs.readFileSync(xlsxPath);
  const zip = await JSZip.loadAsync(buffer);

  const ssFile = zip.file('xl/sharedStrings.xml');
  const sharedStrings = [];
  if (ssFile) {
    const ssXml = await ssFile.async('string');
    for (const siMatch of ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const texts = [...siMatch[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) =>
        decodeXmlEntities(t[1])
      );
      sharedStrings.push(texts.join(''));
    }
  }

  const wbXml = await zip.file('xl/workbook.xml').async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const relMap = {};
  for (const relMatch of relsXml.matchAll(/<Relationship\s+([^>]+?)\/?>/g)) {
    const attrs = relMatch[1];
    relMap[getXmlAttr(attrs, 'Id')] = getXmlAttr(attrs, 'Target').replace(/^\/?/, '');
  }

  const sheets = {};
  for (const sheetMatch of wbXml.matchAll(/<sheet\s+([^>]+?)\/?>/g)) {
    const attrs = sheetMatch[1];
    const name = getXmlAttr(attrs, 'name');
    const rId = getXmlAttr(attrs, 'r:id');
    let target = relMap[rId];
    if (!target) continue;
    if (!target.startsWith('xl/')) target = `xl/${target}`;

    const sheetFile = zip.file(target);
    if (!sheetFile) continue;

    const xml = await sheetFile.async('string');
    const rows = [];
    for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const rowArr = [];
      for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const cAttrs = cellMatch[1];
        const inner = cellMatch[2] || '';
        const ref = getXmlAttr(cAttrs, 'r');
        const type = getXmlAttr(cAttrs, 't');
        const idx = ref ? colRefToIndex(ref) : rowArr.length;

        let val = '';
        if (type === 's') {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          val = vMatch ? (sharedStrings[Number(vMatch[1])] ?? '') : '';
        } else if (type === 'inlineStr') {
          val = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
            .map((x) => decodeXmlEntities(x[1]))
            .join('');
        } else if (type === 'b') {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          val = vMatch ? vMatch[1] === '1' : false;
        } else {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          val = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        }
        rowArr[idx] = val;
      }
      if (rowArr.some((v) => v !== '' && v !== undefined && v !== null)) {
        rows.push(rowArr);
      }
    }
    sheets[name] = rows;
  }
  return sheets;
}

const cleanStr = (val) => {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
};

const toNullableStr = (val) => {
  const s = cleanStr(val);
  return s === '' ? null : s;
};

const toBool = (val, defaultVal = false) => {
  if (typeof val === 'boolean') return val;
  const s = cleanStr(val).toUpperCase();
  if (!s) return defaultVal;
  if (['TRUE', 'SI', 'SÍ', '1', 'YES', 'ACTIVO'].includes(s)) return true;
  if (['FALSE', 'NO', '0', 'INACTIVO'].includes(s)) return false;
  return defaultVal;
};

const toInt = (val, defaultVal = 0) => {
  if (val === '' || val === null || val === undefined) return defaultVal;
  const n = parseInt(String(val).replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : defaultVal;
};

const toNumberOrNull = (val) => {
  const s = cleanStr(val);
  if (!s) return null;
  const num = Number(s.replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
};

const toIsoDateOrNull = (val) => {
  if (val === null || val === undefined) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = cleanStr(val);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (/^\d+(\.\d+)?$/.test(s)) {
    return excelSerialToIsoDate(Number(s));
  }
  return null;
};

const normalizeRolPerfil = (rawRol) => {
  const s = cleanStr(rawRol).toLowerCase();
  if (s.includes('admin')) return 'administrador';
  if (s.includes('super')) return 'supervisor';
  if (s.includes('coord')) return 'coordinador';
  if (s.includes('oper')) return 'operador';
  return 'usuario';
};

// Convertir filas por hoja usando la fila de encabezados real (mínimo 4 columnas y coincidencia completa)
function sheetRowsToObjects(rows, expectedHeaders = []) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  let headerIdx = rows.findIndex((r) => {
    const nonEmptyCount = r.filter((v) => cleanStr(v) !== '').length;
    if (nonEmptyCount < 4) return false;
    const joined = r.map(cleanStr).join(' | ').toLowerCase();
    return expectedHeaders.every((h) => joined.includes(h.toLowerCase()));
  });
  if (headerIdx < 0) headerIdx = 2;
  const headers = rows[headerIdx].map(cleanStr);
  const result = [];
  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const r = rows[i];
    if (!r || !r.some((v) => cleanStr(v) !== '')) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      if (headers[c]) {
        obj[headers[c]] = r[c] !== undefined ? r[c] : '';
      }
    }
    result.push(obj);
  }
  return result;
}

// =============================================================================
// INSPECCIÓN DE ESQUEMA REAL EN POSTGRESQL
// =============================================================================
async function inspectDatabaseSchema(client) {
  const tablesRes = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);
  const existingTables = new Set(tablesRes.rows.map((r) => r.table_name));

  const colsRes = await client.query(`
    SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, character_maximum_length
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position
  `);

  const schemaByTable = new Map();
  for (const row of colsRes.rows) {
    if (!schemaByTable.has(row.table_name)) {
      schemaByTable.set(row.table_name, new Map());
    }
    schemaByTable.get(row.table_name).set(row.column_name, row);
  }

  return { existingTables, schemaByTable };
}

async function resolvePgCryptoFunctions(client) {
  const tryPair = async (cryptFn, saltFn) => {
    try {
      await client.query(`SELECT ${cryptFn}('test', ${saltFn}('bf'))`);
      return { cryptFn, saltFn };
    } catch {
      return null;
    }
  };

  let found = (await tryPair('crypt', 'gen_salt')) || (await tryPair('extensions.crypt', 'extensions.gen_salt'));
  if (found) return found;

  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    found = (await tryPair('crypt', 'gen_salt')) || (await tryPair('extensions.crypt', 'extensions.gen_salt'));
    if (found) return found;
  } catch {
    // Continuar si el rol actual no tiene permiso CREATE EXTENSION
  }
  return null;
}

function coerceValueForColumn(value, colMeta) {
  if (value === undefined) return undefined;
  if (value === null) return null;

  const dt = String(colMeta?.data_type || '').toLowerCase();
  if (dt === 'integer' || dt === 'bigint' || dt === 'smallint') {
    const n = typeof value === 'number' ? Math.trunc(value) : toInt(value, null);
    return n;
  }
  if (dt === 'numeric' || dt === 'decimal' || dt === 'double precision' || dt === 'real') {
    const n = typeof value === 'number' ? value : toNumberOrNull(value);
    return n;
  }
  if (dt === 'boolean') {
    return typeof value === 'boolean' ? value : toBool(value, false);
  }
  if (dt === 'date') {
    return toIsoDateOrNull(value);
  }
  if (dt === 'jsonb' || dt === 'json') {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
  if (dt === 'array') {
    return Array.isArray(value) ? value : [String(value)];
  }
  if (typeof value === 'string' && colMeta?.character_maximum_length && value.length > colMeta.character_maximum_length) {
    return value.slice(0, colMeta.character_maximum_length);
  }
  return value;
}

async function insertDynamic(client, schemaByTable, tableName, fieldMap, rawSqlExpressions = {}) {
  const colMap = schemaByTable.get(tableName);
  if (!colMap || colMap.size === 0) {
    throw new Error(`La tabla "${tableName}" no existe o no tiene columnas inspeccionables en PostgreSQL.`);
  }

  const cols = [];
  const placeholders = [];
  const vals = [];
  let idx = 1;

  for (const [colName, rawSql] of Object.entries(rawSqlExpressions)) {
    if (!colMap.has(colName) || rawSql === undefined) continue;
    cols.push(`"${colName}"`);
    if (typeof rawSql === 'object' && rawSql !== null && rawSql.sql) {
      const paramList = Array.isArray(rawSql.params) ? rawSql.params : [];
      let expr = rawSql.sql;
      for (const p of paramList) {
        expr = expr.replace('?', `$${idx++}`);
        vals.push(p);
      }
      placeholders.push(expr);
    } else {
      placeholders.push(String(rawSql));
    }
  }

  for (const [colName, val] of Object.entries(fieldMap)) {
    if (val === undefined) continue;
    if (!colMap.has(colName) || Object.prototype.hasOwnProperty.call(rawSqlExpressions, colName)) continue;
    const coerced = coerceValueForColumn(val, colMap.get(colName));
    if (coerced === undefined) continue;
    cols.push(`"${colName}"`);
    placeholders.push(`$${idx++}`);
    vals.push(coerced);
  }

  if (cols.length === 0) {
    throw new Error(`No hay columnas válidas para insertar en "${tableName}".`);
  }

  const sql = `INSERT INTO "${tableName}" (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
  const res = await client.query(sql, vals);
  return res.rows[0];
}

// =============================================================================
// RESOLUCIÓN DE ARCHIVO Y ARGUMENTOS CLI
// =============================================================================
function parseCliArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => a.startsWith('--file='))?.slice(7);
  const passArg = args.find((a) => a.startsWith('--password='))?.slice(11);
  const urlArg = args.find((a) => a.startsWith('--url='))?.slice(6);

  const candidates = [
    fileArg,
    process.env.SEED_XLSX_PATH,
    path.join(REPO_ROOT, 'SIGA_FMO_Carga_Limpia_v1.xlsx'),
    path.join(REPO_ROOT, 'backend', 'SIGA_FMO_Carga_Limpia_v1.xlsx'),
    path.join(REPO_ROOT, 'server', 'SIGA_FMO_Carga_Limpia_v1.xlsx'),
    path.join(os.homedir(), 'Downloads', 'SIGA_FMO_Carga_Limpia_v1.xlsx'),
  ].filter(Boolean);

  const xlsxPath = candidates.find((p) => fs.existsSync(p)) || candidates[0];
  const tempPassword = passArg || process.env.SEED_TEMP_PASSWORD || 'Fmo2026*';

  return { dryRun, xlsxPath, tempPassword, urlArg };
}

function resolveDatabaseUrl(urlArg) {
  if (urlArg && urlArg.trim() !== '') {
    return urlArg.trim();
  }
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== '') {
    return process.env.DATABASE_URL.trim();
  }
  throw new Error(
    'DATABASE_URL no está configurada. Exporta DATABASE_URL con las credenciales válidas de PostgreSQL/Supabase antes de ejecutar este script.'
  );
}

// =============================================================================
// EJECUCIÓN PRINCIPAL DE CARGA LIMPIA DESDE CERO
// =============================================================================
async function main() {
  const { dryRun, xlsxPath, tempPassword, urlArg } = parseCliArgs();

  console.log('════════════════════════════════════════════════════════════════════');
  console.log(' SIGA-FMO · CARGA LIMPIA DESDE CERO (SIGA_FMO_Carga_Limpia_v1.xlsx)');
  console.log('════════════════════════════════════════════════════════════════════');
  console.log(` Archivo fuente : ${xlsxPath}`);
  console.log(` Modo           : ${dryRun ? 'DRY-RUN (sin modificar BD)' : 'ESCRITURA TRANSACCIONAL (BEGIN...COMMIT)'}`);

  // 1. Leer y validar el libro XLSX antes de tocar la base de datos
  const sheets = await readWorkbookSheets(xlsxPath);

  const usuariosRows = sheetRowsToObjects(sheets['1_Usuarios_Perfiles'], ['Documento (Temporal)', 'Nombre Completo']);
  const activosRows = sheetRowsToObjects(sheets['2_Activos_Tecnologicos'], ['Código / Placa', 'Nombre del Activo']);
  const electronicaRows = sheetRowsToObjects(sheets['3_Equipos_Electronica'], ['Código Electrónica', 'Nombre del Equipo']);
  const consumiblesRows = sheetRowsToObjects(sheets['4_Consumibles_Robotica'], ['Código', 'Nombre del Insumo']);
  const mobiliarioRows = sheetRowsToObjects(sheets['5_Mobiliario_Enseres'], ['Código (MOB-XXXX)', 'Nombre del Mobiliario']);
  const prestamosRows = sheetRowsToObjects(sheets['6_Prestamos_Limpios'], ['Código Préstamo', 'Placa Activo']);

  console.log('\n Conteo detectado en el libro Excel (omitiendo 7_Validacion_Duplicados):');
  console.log(`  • 1_Usuarios_Perfiles     : ${usuariosRows.length} (esperado: ${EXPECTED_COUNTS.perfiles})`);
  console.log(`  • 2_Activos_Tecnologicos  : ${activosRows.length} (esperado: ${EXPECTED_COUNTS.activos})`);
  console.log(`  • 3_Equipos_Electronica   : ${electronicaRows.length} (esperado: ${EXPECTED_COUNTS.equipos_electronica})`);
  console.log(`  • 4_Consumibles_Robotica  : ${consumiblesRows.length} (esperado: ${EXPECTED_COUNTS.consumibles})`);
  console.log(`  • 5_Mobiliario_Enseres    : ${mobiliarioRows.length} (esperado: ${EXPECTED_COUNTS.mobiliario})`);
  console.log(`  • 6_Prestamos_Limpios     : ${prestamosRows.length} (esperado: ${EXPECTED_COUNTS.prestamos})`);

  const dbUrl = resolveDatabaseUrl(urlArg);
  const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
  const client = new Client({
    connectionString: dbUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  await client.connect();
  console.log('\n✅ Conexión directa a PostgreSQL establecida.');

  try {
    // 2. Inspección previa del esquema real en information_schema
    const { existingTables, schemaByTable } = await inspectDatabaseSchema(client);

    console.log('\n🔍 Inspección previa de esquema real (information_schema.columns):');
    for (const tbl of TABLES_TO_INSPECT) {
      const colMap = schemaByTable.get(tbl);
      if (!colMap) {
        console.log(`  ⚠️  ${tbl}: NO existe en el esquema public actual.`);
      } else {
        const colsPreview = [...colMap.values()]
          .map((c) => `${c.column_name}(${c.data_type})`)
          .join(', ');
        console.log(`  ✓ ${tbl} (${colMap.size} cols): ${colsPreview}`);
      }
    }

    // Verificar tablas requeridas
    const requiredTargetTables = ['perfiles', 'activos', 'equipos_electronica', 'consumibles', 'mobiliario', 'prestamos'];
    const missingRequired = requiredTargetTables.filter((t) => !existingTables.has(t));
    if (missingRequired.length > 0) {
      throw new Error(
        `Faltan tablas obligatorias en PostgreSQL para completar la carga: ${missingRequired.join(', ')}. Ejecuta primero las migraciones SQL de Supabase.`
      );
    }

    // Verificar catálogos base intactos (sedes y proyectos_steam)
    for (const catTbl of ['sedes', 'proyectos_steam']) {
      if (existingTables.has(catTbl)) {
        const catCountRes = await client.query(`SELECT COUNT(*)::int AS total FROM "${catTbl}"`);
        console.log(`  ℹ️  Catálogo protegido "${catTbl}": ${catCountRes.rows[0].total} registros (se conservará intacto).`);
      }
    }

    const pgCrypto = await resolvePgCryptoFunctions(client);
    if (!pgCrypto) {
      throw new Error('No se encontró la extensión pgcrypto (crypt / gen_salt) para hashear contraseñas bcrypt.');
    }

    if (dryRun) {
      console.log('\n🏁 DRY-RUN finalizado sin escribir cambios en PostgreSQL.');
      return;
    }

    // 3. Inicio de transacción atómica (TRUNCATE + 6 pasos de carga)
    await client.query('BEGIN');

    const tablesToTruncate = OPERATIONAL_TABLES_TRUNCATE_ORDER.filter((t) => existingTables.has(t));
    if (tablesToTruncate.length > 0) {
      const quoted = tablesToTruncate.map((t) => `"${t}"`).join(', ');
      console.log(`\n🧹 Limpiando tablas operativas (${tablesToTruncate.length}): ${tablesToTruncate.join(', ')}`);
      await client.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
    }

    // =========================================================================
    // PASO 1: 1_Usuarios_Perfiles -> perfiles
    // =========================================================================
    const perfilesByDoc = new Map();
    const perfilesCols = schemaByTable.get('perfiles');
    const perfilIdIsUuid = String(perfilesCols.get('id')?.data_type || '').toLowerCase() === 'uuid';

    for (const row of usuariosRows) {
      const doc = cleanStr(row['Documento (Temporal)']);
      const nombre = cleanStr(row['Nombre Completo']);
      const email = cleanStr(row['Correo Electrónico (Original PDF)']);
      const telefono = toNullableStr(row['Teléfono']);
      const cargo = toNullableStr(row['Cargo']);
      const area = toNullableStr(row['Área']);
      const direccion = toNullableStr(row['Dirección']);
      const sede = cleanStr(row['Sede Oficial']) || 'Medellín';
      const rol = normalizeRolPerfil(row['Rol Sugerido SIGA-FMO']);
      const obs = toNullableStr(row['Observaciones']);
      const isPendingEmail = email.toUpperCase() === 'PENDIENTE_CORREO' || !email.includes('@');
      const activo = isPendingEmail ? false : toBool(row['Activo'], true);

      const fieldMap = {
        documento: doc,
        nombre_completo: nombre,
        nombre,
        email,
        correo: email,
        telefono,
        cargo,
        area,
        direccion,
        sede,
        rol,
        activo,
        observaciones: obs,
        notas: obs,
      };

      if (perfilIdIsUuid) {
        fieldMap.id = crypto.randomUUID();
      }
      if (perfilesCols.has('proyectos_asignados')) {
        const dtProy = String(perfilesCols.get('proyectos_asignados')?.data_type || '').toLowerCase();
        fieldMap.proyectos_asignados = dtProy === 'array' ? [] : JSON.stringify([]);
      }

      const rawSql = {};
      if (perfilesCols.has('password')) {
        rawSql.password = {
          sql: `${pgCrypto.cryptFn}(?, ${pgCrypto.saltFn}('bf'))`,
          params: [tempPassword],
        };
      }

      const inserted = await insertDynamic(client, schemaByTable, 'perfiles', fieldMap, rawSql);
      perfilesByDoc.set(doc, inserted);
    }
    console.log(` ✅ Paso 1 completado: ${perfilesByDoc.size} perfiles insertados (temp password hash bcrypt asignado).`);

    // =========================================================================
    // PASO 2: 2_Activos_Tecnologicos -> activos
    // =========================================================================
    const activosByPlaca = new Map();
    const activosCols = schemaByTable.get('activos');

    for (const row of activosRows) {
      const placa = cleanStr(row['Código / Placa']).toUpperCase();
      const nombre = cleanStr(row['Nombre del Activo']);
      const categoria = toNullableStr(row['Categoría']);
      const marca = toNullableStr(row['Marca']);
      const modelo = toNullableStr(row['Modelo']);
      const serial = toNullableStr(row['Serial']);
      const espec = toNullableStr(row['Especificaciones']);
      const desc = toNullableStr(row['Descripción']);
      const cantidad = Math.max(1, toInt(row['Cantidad'], 1));
      const sede = cleanStr(row['Sede']) || 'Medellín';
      const estadoRaw = cleanStr(row['Estado']);
      const estado = estadoRaw.toLowerCase().includes('campo') ? 'En campo' : (estadoRaw || 'Disponible');
      const condicion = toNullableStr(row['Condición']) || 'Bueno';
      const valorCompra = toNumberOrNull(row['Valor Compra (COP)']);
      const fechaCompra = toIsoDateOrNull(row['Fecha Compra']);
      const vencGarantia = toIsoDateOrNull(row['Venc. Garantía']);
      const enContabilidad = toBool(row['En Contabilidad'], false);
      const custodio = toNullableStr(row['Custodio Actual (Limpio)']);
      const origen = toNullableStr(row['Origen']);
      const obsOriginal = toNullableStr(row['Observaciones']);

      // Conservar datos enriquecidos en observaciones si no existen columnas dedicadas
      const extras = [
        obsOriginal,
        !activosCols.has('especificaciones') && espec ? `Specs: ${espec}` : null,
        !activosCols.has('origen') && origen ? `Origen: ${origen}` : null,
        !activosCols.has('valor_compra') && valorCompra !== null ? `Valor Compra: $${valorCompra} COP` : null,
        !activosCols.has('fecha_compra') && fechaCompra ? `Fecha Compra: ${fechaCompra}` : null,
      ].filter(Boolean);

      const fieldMap = {
        placa,
        nombre,
        categoria,
        marca,
        modelo,
        serial,
        especificaciones: espec,
        descripcion: desc || espec,
        cantidad,
        sede,
        ubicacion: sede,
        estado,
        condicion,
        valor_compra: valorCompra,
        valor_estimado: valorCompra,
        fecha_compra: fechaCompra,
        fecha_adquisicion: fechaCompra,
        fecha_vencimiento_garantia: vencGarantia,
        garantia: vencGarantia,
        en_contabilidad: enContabilidad,
        custodio,
        responsable: custodio || 'Bodega Central',
        origen,
        observaciones: extras.length > 0 ? extras.join(' | ') : null,
      };

      const inserted = await insertDynamic(client, schemaByTable, 'activos', fieldMap);
      activosByPlaca.set(placa, inserted);
    }
    console.log(` ✅ Paso 2 completado: ${activosByPlaca.size} activos tecnológicos insertados.`);

    // =========================================================================
    // PASO 3: 3_Equipos_Electronica -> equipos_electronica
    // =========================================================================
    const elecCols = schemaByTable.get('equipos_electronica');
    const elecIdIsUuid = String(elecCols.get('id')?.data_type || '').toLowerCase() === 'uuid';
    let elecCount = 0;

    for (const row of electronicaRows) {
      const placa = cleanStr(row['Código Electrónica']).toUpperCase();
      const codOrigen = toNullableStr(row['Código Origen']);
      const nombre = cleanStr(row['Nombre del Equipo / Kit']);
      const subcategoria = cleanStr(row['Subcategoría']) || 'Instrumentación';
      const cantidad = Math.max(1, toInt(row['Cantidad'], 1));
      const unidad = toNullableStr(row['Unidad']) || 'Unidad';
      const programa = cleanStr(row['Programa FMO']) || 'Robótica';
      const desc = toNullableStr(row['Descripción']);
      const caract = toNullableStr(row['Características']);
      const sede = cleanStr(row['Sede']) || 'Medellín';
      const ubicacion = cleanStr(row['Ubicación Física']) || 'Laboratorio de Robótica';
      const estado = cleanStr(row['Estado']) || 'Disponible';
      const condicion = cleanStr(row['Condición']) || 'Bueno';
      const obs = toNullableStr(row['Observaciones']);

      const obsFull = [
        desc,
        !elecCols.has('caracteristicas') && caract ? `Características: ${caract}` : null,
        !elecCols.has('codigo_origen') && codOrigen ? `Código origen: ${codOrigen}` : null,
        !elecCols.has('unidad_medida') && unidad ? `Unidad: ${unidad}` : null,
        obs,
      ].filter(Boolean);

      const fieldMap = {
        placa,
        codigo_origen: codOrigen,
        nombre,
        subcategoria,
        marca: caract || '',
        modelo: codOrigen ? `Ref. ${codOrigen}` : '',
        serial: codOrigen || '',
        cantidad,
        unidad_medida: unidad,
        unidad,
        area_asignada: programa,
        programa,
        descripcion: desc,
        caracteristicas: caract,
        sede,
        ubicacion,
        estado,
        condicion,
        responsable: 'Bodega Central',
        observaciones: obsFull.length > 0 ? obsFull.join(' | ') : '',
      };
      if (elecIdIsUuid) {
        fieldMap.id = crypto.randomUUID();
      }

      await insertDynamic(client, schemaByTable, 'equipos_electronica', fieldMap);
      elecCount += 1;
    }
    console.log(` ✅ Paso 3 completado: ${elecCount} equipos de electrónica insertados.`);

    // =========================================================================
    // PASO 4: 4_Consumibles_Robotica -> consumibles
    // =========================================================================
    const consCols = schemaByTable.get('consumibles');
    let consCount = 0;

    for (const row of consumiblesRows) {
      const id = cleanStr(row['Código']);
      const material = cleanStr(row['Nombre del Insumo']);
      const subcategoria = cleanStr(row['Subcategoría Oficial (8)']) || 'Componentes Electrónicos';
      const disponible = Math.max(0, toInt(row['Cantidad'], 0));
      const unidad = cleanStr(row['Unidad de Medida']) || 'Unidad';
      const minimo = Math.max(0, toInt(row['Stock Mínimo Sug.'], 5));
      const desc = toNullableStr(row['Descripción']);
      const caract = toNullableStr(row['Características']);
      const sede = cleanStr(row['Sede']) || 'Medellín';
      const estado = cleanStr(row['Estado']) || 'Bueno';
      const obs = toNullableStr(row['Observaciones']);

      const obsFull = [
        !consCols.has('descripcion') && desc ? desc : null,
        !consCols.has('caracteristicas') && caract ? `Características: ${caract}` : null,
        !consCols.has('unidad_medida') && unidad ? `Unidad: ${unidad}` : null,
        obs,
      ].filter(Boolean);

      const fieldMap = {
        id,
        material,
        categoria: subcategoria,
        disponible,
        unidad_medida: unidad,
        unidad,
        minimo,
        stock_minimo: minimo,
        descripcion: desc,
        caracteristicas: caract,
        ubicacion: sede,
        sede,
        estado,
        condicion: obs && obs.toLowerCase().includes('nuevo') ? 'Nuevo' : 'Bueno',
        observaciones: obsFull.length > 0 ? obsFull.join(' | ') : null,
        area: 'Robótica',
        area_asignada: 'Robótica',
        tipo_inventario: 'consumible',
        subtipo: 'robotica',
      };

      await insertDynamic(client, schemaByTable, 'consumibles', fieldMap);
      consCount += 1;
    }
    console.log(` ✅ Paso 4 completado: ${consCount} consumibles de robótica insertados.`);

    // =========================================================================
    // PASO 5: 5_Mobiliario_Enseres -> mobiliario
    // =========================================================================
    const mobCols = schemaByTable.get('mobiliario');
    const mobIdIsUuid = String(mobCols.get('id')?.data_type || '').toLowerCase() === 'uuid';
    let mobCount = 0;

    for (const row of mobiliarioRows) {
      const codigo = cleanStr(row['Código (MOB-XXXX)']).toUpperCase();
      const nombre = cleanStr(row['Nombre del Mobiliario / Enser']);
      const categoria = cleanStr(row['Categoría']) || 'Otros';
      const cantidad = Math.max(1, toInt(row['Cantidad'], 1));
      const marca = toNullableStr(row['Marca']);
      const desc = toNullableStr(row['Descripción']);
      const largo = toNumberOrNull(row['Largo (cm)']);
      const ancho = toNumberOrNull(row['Ancho (cm)']);
      const alto = toNumberOrNull(row['Alto (cm)']);
      const sede = cleanStr(row['Sede']) || 'Medellín';
      const ubicacionEsp = cleanStr(row['Ubicación Específica']) || 'Oficina FMO';
      const estadoCons = cleanStr(row['Estado Conservación']) || 'Bueno';
      const enContabilidad = toBool(row['En Contabilidad'], false);
      const origen = toNullableStr(row['Origen']);
      const obs = toNullableStr(row['Observaciones']);

      const dimParts = [
        largo !== null ? `${largo}` : null,
        ancho !== null ? `${ancho}` : null,
        alto !== null ? `${alto}` : null,
      ].filter(Boolean);
      const dimensiones = dimParts.length > 0 ? `${dimParts.join(' x ')} cm` : '';

      const fieldMap = {
        codigo,
        placa: codigo,
        id_referencia: codigo,
        nombre,
        elemento: nombre,
        categoria: 'Mobiliario',
        subcategoria: categoria,
        cantidad,
        disponible: cantidad,
        stock: cantidad,
        marca,
        descripcion: [desc, dimensiones ? `Dim: ${dimensiones}` : null, obs].filter(Boolean).join(' | ') || nombre,
        largo_cm: largo,
        ancho_cm: ancho,
        alto_cm: alto,
        largo,
        ancho,
        alto,
        dimensiones,
        sede,
        ubicacion: sede,
        ubicacion_fisica: sede,
        ubicacion_especifica: ubicacionEsp,
        ubicacion_estante: ubicacionEsp,
        espacio: ubicacionEsp,
        espacio_asignado: ubicacionEsp,
        estado: estadoCons,
        condicion: estadoCons,
        condicion_fisica: estadoCons,
        estado_conservacion: estadoCons,
        estado_operativo: 'Disponible',
        en_contabilidad: enContabilidad,
        proveedor: origen,
        proveedor_origen: origen,
        origen,
        observaciones: obs,
        responsable: 'Bodega Central',
        custodio: 'Bodega Central',
      };
      if (mobIdIsUuid) {
        fieldMap.id = crypto.randomUUID();
      }

      await insertDynamic(client, schemaByTable, 'mobiliario', fieldMap);
      mobCount += 1;
    }
    console.log(` ✅ Paso 5 completado: ${mobCount} registros de mobiliario insertados.`);

    // =========================================================================
    // PASO 6: 6_Prestamos_Limpios -> prestamos (y sincronización de activos)
    // =========================================================================
    const prestCols = schemaByTable.get('prestamos');
    const prestIdIsUuid = String(prestCols.get('id')?.data_type || '').toLowerCase() === 'uuid';
    let prestCount = 0;

    for (const row of prestamosRows) {
      const codigoPrest = cleanStr(row['Código Préstamo']);
      const placa = cleanStr(row['Placa Activo']).toUpperCase();
      const serial = toNullableStr(row['Serial Activo']);
      const nombreActivo = cleanStr(row['Nombre Activo']);
      const docCustodio = cleanStr(row['Doc. Custodio (Temp)']);
      const custodioResp = cleanStr(row['Custodio Responsable']);
      const correoCustodio = toNullableStr(row['Correo Custodio']);
      const sede = cleanStr(row['Sede Oficial']) || 'Medellín';
      const fechaDevRaw = cleanStr(row['Fecha Dev. Pactada (Opcional)']);
      const fechaDev = fechaDevRaw ? toIsoDateOrNull(fechaDevRaw) : null; // NULL por diseño
      const obs = cleanStr(row['Observaciones']) || `Préstamo conciliado ${codigoPrest}`;

      const activoRow = activosByPlaca.get(placa);
      if (!activoRow) {
        throw new Error(`No se encontró el activo "${placa}" en activos al cargar préstamo "${codigoPrest}".`);
      }
      const perfilRow = perfilesByDoc.get(docCustodio);
      if (!perfilRow) {
        throw new Error(`No se encontró el perfil con documento "${docCustodio}" al cargar préstamo "${codigoPrest}".`);
      }

      const fieldMap = {
        codigo: codigoPrest,
        codigo_prestamo: codigoPrest,
        activo_id: activoRow.id,
        placa_activo: activoRow.placa,
        codigo_placa_activo: activoRow.placa,
        serial_activo: serial || activoRow.serial,
        nombre_activo: nombreActivo || activoRow.nombre,
        usuario_id: perfilRow.id,
        custodio_id: perfilRow.id,
        documento_custodio: docCustodio,
        solicitante: custodioResp || perfilRow.nombre_completo,
        custodio: custodioResp || perfilRow.nombre_completo,
        correo_custodio: correoCustodio || perfilRow.email,
        sede,
        motivo: `[${codigoPrest}] ${obs}`,
        observaciones: obs,
        fecha_devolucion_esperada: fechaDev,
        fecha_devolucion_estimada: fechaDev,
        fecha_devolucion_real: null,
        estado: 'Activo',
      };
      if (prestIdIsUuid) {
        fieldMap.id = crypto.randomUUID();
      }

      await insertDynamic(client, schemaByTable, 'prestamos', fieldMap);

      // Sincronizar estado "En campo", custodio y fecha_devolucion en activos
      await client.query(
        `UPDATE activos
         SET estado = 'En campo',
             custodio = $1,
             fecha_devolucion = $2
         WHERE LOWER(placa) = LOWER($3)`,
        [custodioResp || perfilRow.nombre_completo, fechaDev, activoRow.placa]
      );

      prestCount += 1;
    }
    console.log(` ✅ Paso 6 completado: ${prestCount} préstamos insertados y activos sincronizados.`);

    await client.query('COMMIT');
    console.log('\n💾 COMMIT ejecutado con éxito.');

    // =========================================================================
    // 4. VERIFICACIÓN POST-CARGA CONTRA CIFRAS ESPERADAS
    // =========================================================================
    console.log('\n📊 RESUMEN POST-CARGA (SELECT COUNT(*) vs esperado):');
    let allMatched = true;
    for (const [table, expected] of Object.entries(EXPECTED_COUNTS)) {
      const cntRes = await client.query(`SELECT COUNT(*)::int AS total FROM "${table}"`);
      const actual = cntRes.rows[0]?.total ?? 0;
      const ok = actual === expected;
      if (!ok) allMatched = false;
      console.log(`  ${ok ? '✅' : '❌'} ${table.padEnd(20, ' ')} -> actual: ${String(actual).padStart(4, ' ')} | esperado: ${expected}`);
    }

    // Verificar usuario administrador principal (sgaleano@fundaorth.org)
    const adminCheck = await client.query(
      `SELECT id, documento, nombre_completo, email, rol, activo,
              (${pgCrypto.cryptFn}($1, password) = password) AS password_ok
       FROM perfiles
       WHERE LOWER(email) = 'sgaleano@fundaorth.org'
       LIMIT 1`,
      [tempPassword]
    );
    if (adminCheck.rows[0]) {
      const a = adminCheck.rows[0];
      console.log(
        `\n👤 Verificación login Administrador (${a.email}): rol=${a.rol}, activo=${a.activo}, doc=${a.documento}, bcrypt_ok=${a.password_ok}`
      );
    } else {
      console.log('\n⚠️  No se encontró sgaleano@fundaorth.org en perfiles.');
      allMatched = false;
    }

    if (!allMatched) {
      throw new Error('Alguno de los conteos o verificaciones post-carga no coincidió con lo esperado.');
    }

    console.log('\n🎉 Carga limpia desde cero verificada al 100%.');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
      console.error('\n↩️  ROLLBACK ejecutado automáticamente debido a un error.');
    } catch {
      // Ya estaba fuera de transacción
    }
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('\n❌ Error en seed_from_zero.js:', err.message);
  process.exit(1);
});
