/**
 * Ejecutor transaccional para operaciones multi-categoría en Préstamos y Entregas (SIGA-FMO).
 * Realiza pre-validación completa bajo bloqueo FOR UPDATE antes de escribir en PostgreSQL/Supabase,
 * y registra préstamos, remisiones, entregas y auditoría sin duplicados en una sola transacción.
 */

const normalizeLower = (val) => String(val ?? '').trim().toLowerCase();

const consolidateInputItems = (rawItems = []) => {
  const equipos = [];
  const equiposSeen = new Set();
  const qtyByKey = new Map();

  for (const it of Array.isArray(rawItems) ? rawItems : []) {
    if (!it || typeof it !== 'object') continue;
    const categoriaKey = String(it.categoriaKey || '').trim().toLowerCase();
    const qty = Math.max(1, parseInt(it.cantidad ?? it.cantidadEntrega, 10) || 1);

    if (categoriaKey === 'equipos') {
      const placa = String(it.placa || it.code || it.id || '').trim();
      if (!placa) continue;
      const k = placa.toUpperCase();
      if (equiposSeen.has(k)) continue;
      equiposSeen.add(k);
      equipos.push({
        categoriaKey: 'equipos',
        placa,
        nombre: String(it.nombre || `Equipo (${placa})`).trim(),
      });
      continue;
    }

    if (['electronica', 'mobiliario', 'consumibles', 'papeleria'].includes(categoriaKey)) {
      const code = String(it.rawId || it.placa || it.code || it.id || '').trim();
      if (!code) continue;
      const mapKey = `${categoriaKey}:${code.toUpperCase()}`;
      const prev = qtyByKey.get(mapKey);
      if (prev) {
        prev.cantidad += qty;
      } else {
        qtyByKey.set(mapKey, {
          categoriaKey,
          code,
          nombre: String(it.nombre || `${categoriaKey} (${code})`).trim(),
          cantidad: qty,
        });
      }
    }
  }

  const electronica = [];
  const mobiliario = [];
  const consumibles = [];
  const papeleria = [];

  for (const entry of qtyByKey.values()) {
    if (entry.categoriaKey === 'electronica') electronica.push(entry);
    else if (entry.categoriaKey === 'mobiliario') mobiliario.push(entry);
    else if (entry.categoriaKey === 'consumibles') consumibles.push(entry);
    else if (entry.categoriaKey === 'papeleria') papeleria.push(entry);
  }

  return { equipos, electronica, mobiliario, consumibles, papeleria };
};

const writeHistorialSafeTx = async (client, insertDynamicRow, entry) => {
  try {
    await client.query('SAVEPOINT sp_hist_multi');
    const inserted = await insertDynamicRow(client, 'historial_movimientos', entry);
    await client.query('RELEASE SAVEPOINT sp_hist_multi');
    return inserted;
  } catch (err) {
    try {
      await client.query('ROLLBACK TO SAVEPOINT sp_hist_multi');
    } catch (_) {}
    console.warn('[multiCategoryOperation] Aviso al escribir historial_movimientos:', err?.message);
    return null;
  }
};

const generateUniqueRemisionId = async (client) => {
  const year = new Date().getFullYear();
  const countRes = await client.query('SELECT COUNT(*) AS total FROM remisiones_consumibles');
  let nextSeq = (parseInt(countRes.rows[0]?.total || '0', 10) || 0) + 1;

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = `REM-${year}-${String(nextSeq + attempt).padStart(4, '0')}`;
    const existsRes = await client.query(
      'SELECT 1 FROM remisiones_consumibles WHERE LOWER(remision_id) = LOWER($1) LIMIT 1',
      [candidate]
    );
    if ((existsRes.rows || []).length === 0) {
      return candidate;
    }
  }

  return `REM-${year}-${Date.now().toString().slice(-6)}`;
};

export async function executeMultiCategoryOperation(
  client,
  body = {},
  { insertDynamicRow }
) {
  const custodio = String(
    body.person || body.solicitante || body.responsable_recibe || body.responsable || ''
  ).trim();
  const documento = body.solicitante_documento ? String(body.solicitante_documento).trim() : null;
  const sede = String(body.sede || 'Medellín').trim() || 'Medellín';
  const proyecto = String(body.proyecto || '').trim();
  const motivoBase = String(body.motivo || body.motive || '').trim();
  const fechaSalida = body.fecha_salida ? String(body.fecha_salida).trim() : null;
  const fechaDevolucion =
    body.fecha_devolucion_esperada && String(body.fecha_devolucion_esperada).trim() !== ''
      ? String(body.fecha_devolucion_esperada).trim()
      : null;

  if (!custodio) {
    return {
      status: 400,
      payload: {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Debes indicar el Custodio / Solicitante Responsable.',
      },
    };
  }

  const grouped = consolidateInputItems(body.items);
  const totalCount =
    grouped.equipos.length +
    grouped.electronica.length +
    grouped.mobiliario.length +
    grouped.consumibles.length +
    grouped.papeleria.length;

  if (totalCount === 0) {
    return {
      status: 400,
      payload: {
        success: false,
        code: 'EMPTY_CART',
        message: 'Debes agregar al menos un ítem de inventario para registrar la operación.',
      },
    };
  }

  const motivoPrestamo = [proyecto, motivoBase].filter(Boolean).join(' - ') || 'Préstamo para formación y actividades de sede';
  const motivoEntrega = [proyecto, motivoBase].filter(Boolean).join(' - ') || 'Salida de material para taller / semillero';

  try {
    await client.query('BEGIN');

    // =========================================================================
    // FASE A: PRE-VALIDACIÓN COMPLETA CON BLOQUEO FOR UPDATE (SIN ESCRITURAS)
    // =========================================================================
    const validatedEquipos = [];
    for (const reqEq of grouped.equipos) {
      const res = await client.query(
        'SELECT * FROM activos WHERE LOWER(placa) = LOWER($1) FOR UPDATE',
        [reqEq.placa]
      );
      if ((res.rows || []).length === 0) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'ITEM_NOT_FOUND',
            failedItem: reqEq,
            message: `El equipo "${reqEq.nombre}" (${reqEq.placa}) ya no existe en el inventario.`,
          },
        };
      }
      const row = res.rows[0];
      const st = normalizeLower(row.estado || 'Disponible');
      if (st !== 'disponible') {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqEq,
            message: `El equipo "${row.nombre || reqEq.nombre}" (${row.placa}) no está disponible (estado actual: ${row.estado}).`,
          },
        };
      }
      validatedEquipos.push({ row, req: reqEq });
    }

    const validatedElectronica = [];
    for (const reqEle of grouped.electronica) {
      const res = await client.query(
        'SELECT * FROM equipos_electronica WHERE LOWER(placa) = LOWER($1) FOR UPDATE',
        [reqEle.code]
      );
      if ((res.rows || []).length === 0) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'ITEM_NOT_FOUND',
            failedItem: reqEle,
            message: `El equipo de electrónica "${reqEle.nombre}" (${reqEle.code}) no existe en la base de datos.`,
          },
        };
      }
      const row = res.rows[0];
      const stLower = normalizeLower(row.estado || 'Disponible');
      if (/baja|repara|mantenim|dañ|averi/.test(stLower)) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqEle,
            message: `El equipo "${row.nombre || reqEle.nombre}" (${row.placa}) está fuera de servicio (${row.estado}).`,
          },
        };
      }

      const loansRes = await client.query(
        `SELECT COALESCE(SUM(GREATEST(1, COALESCE(cantidad, 1))), 0) AS prestadas
         FROM prestamos
         WHERE LOWER(placa_activo) = LOWER($1)
           AND LOWER(COALESCE(estado, 'activo')) NOT IN ('devuelto', 'cancelado', 'anulado', 'cerrado')`,
        [row.placa]
      );
      const prestadas = parseInt(loansRes.rows[0]?.prestadas || '0', 10) || 0;
      const totalUnidades =
        row.cantidad !== undefined && row.cantidad !== null && row.cantidad !== ''
          ? Math.max(0, parseInt(row.cantidad, 10) || 0)
          : 1;
      const libres = Math.max(0, totalUnidades - prestadas);

      if (libres < reqEle.cantidad) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqEle,
            message: `Stock insuficiente para "${row.nombre || reqEle.nombre}" (${row.placa}): solicitaste ${reqEle.cantidad}, disponibles ${libres}.`,
          },
        };
      }

      validatedElectronica.push({ row, req: reqEle, libres });
    }

    const validatedMobiliario = [];
    for (const reqMob of grouped.mobiliario) {
      const res = await client.query(
        'SELECT * FROM mobiliario WHERE LOWER(placa) = LOWER($1) OR id::text = $1 FOR UPDATE',
        [reqMob.code]
      );
      if ((res.rows || []).length === 0) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'ITEM_NOT_FOUND',
            failedItem: reqMob,
            message: `El mobiliario "${reqMob.nombre}" (${reqMob.code}) no existe en la base de datos.`,
          },
        };
      }
      const row = res.rows[0];
      const stLower = normalizeLower(row.estado_conservacion || row.estado || 'Bueno');
      if (/baja|dañ|malo|inserv/.test(stLower)) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqMob,
            message: `El mobiliario "${row.nombre || reqMob.nombre}" (${row.placa}) no está apto para préstamo (${row.estado_conservacion}).`,
          },
        };
      }

      const loansRes = await client.query(
        `SELECT COALESCE(SUM(GREATEST(1, COALESCE(cantidad, 1))), 0) AS prestadas
         FROM prestamos
         WHERE LOWER(placa_activo) = LOWER($1)
           AND LOWER(COALESCE(estado, 'activo')) NOT IN ('devuelto', 'cancelado', 'anulado', 'cerrado')`,
        [row.placa]
      );
      const prestadas = parseInt(loansRes.rows[0]?.prestadas || '0', 10) || 0;
      const totalUnidades =
        row.cantidad !== undefined && row.cantidad !== null && row.cantidad !== ''
          ? Math.max(0, parseInt(row.cantidad, 10) || 0)
          : 1;
      const libres = Math.max(0, totalUnidades - prestadas);

      if (libres < reqMob.cantidad) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqMob,
            message: `Stock insuficiente para "${row.nombre || reqMob.nombre}" (${row.placa}): solicitaste ${reqMob.cantidad}, disponibles ${libres}.`,
          },
        };
      }

      validatedMobiliario.push({ row, req: reqMob, libres });
    }

    const validatedConsumibles = [];
    for (const reqCons of grouped.consumibles) {
      const res = await client.query(
        'SELECT * FROM consumibles WHERE LOWER(id) = LOWER($1) FOR UPDATE',
        [reqCons.code]
      );
      if ((res.rows || []).length === 0) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'ITEM_NOT_FOUND',
            failedItem: reqCons,
            message: `El consumible "${reqCons.nombre}" (${reqCons.code}) no existe en bodega.`,
          },
        };
      }
      const row = res.rows[0];
      const disp = Math.max(0, parseInt(row.disponible, 10) || 0);
      if (disp < reqCons.cantidad) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqCons,
            message: `Stock insuficiente para "${row.material || reqCons.nombre}" (${row.id}): solicitaste ${reqCons.cantidad}, disponibles ${disp}.`,
          },
        };
      }
      validatedConsumibles.push({ row, req: reqCons, disp });
    }

    const validatedPapeleria = [];
    for (const reqPap of grouped.papeleria) {
      const res = await client.query(
        'SELECT * FROM papeleria WHERE LOWER(id) = LOWER($1) FOR UPDATE',
        [reqPap.code]
      );
      if ((res.rows || []).length === 0) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'ITEM_NOT_FOUND',
            failedItem: reqPap,
            message: `El insumo de papelería "${reqPap.nombre}" (${reqPap.code}) no existe en bodega.`,
          },
        };
      }
      const row = res.rows[0];
      const disp = Math.max(0, parseInt(row.disponible, 10) || 0);
      if (disp < reqPap.cantidad) {
        await client.query('ROLLBACK');
        return {
          status: 409,
          payload: {
            success: false,
            code: 'INSUFFICIENT_STOCK',
            failedItem: reqPap,
            message: `Stock insuficiente para "${row.material || reqPap.nombre}" (${row.id}): solicitaste ${reqPap.cantidad}, disponibles ${disp}.`,
          },
        };
      }
      validatedPapeleria.push({ row, req: reqPap, disp });
    }

    // =========================================================================
    // FASE B: ESCRITURA ATÓMICA POR CATEGORÍA
    // =========================================================================
    const prestamosCreados = [];
    const historialRegistrado = [];
    const nowIso = new Date().toISOString();

    // 1. Equipos Tecnológicos
    for (const { row } of validatedEquipos) {
      const inserted = await insertDynamicRow(client, 'prestamos', {
        placa_activo: row.placa,
        solicitante: custodio,
        solicitante_documento: documento,
        sede,
        motivo: motivoPrestamo,
        fecha_salida: fechaSalida,
        fecha_devolucion_esperada: fechaDevolucion,
        estado: 'Activo',
        tipo_item: 'activo',
        cantidad: 1,
      });
      prestamosCreados.push(inserted);

      await client.query(
        `UPDATE activos
         SET estado = 'En campo',
             custodio = $1,
             fecha_devolucion = $2
         WHERE LOWER(placa) = LOWER($3)`,
        [custodio, fechaDevolucion, row.placa]
      );

      const histRow = await writeHistorialSafeTx(client, insertDynamicRow, {
        tipo: 'Préstamo',
        elemento: row.nombre || `Equipo (${row.placa})`,
        elemento_nombre: row.nombre || `Equipo (${row.placa})`,
        id_referencia: row.placa,
        placa_o_id: row.placa,
        codigo: row.placa,
        cantidad: 1,
        responsable: custodio,
        documento_responsable: documento,
        sede,
        motivo: motivoPrestamo,
        detalles: motivoPrestamo,
        fecha: nowIso,
      });
      if (histRow) historialRegistrado.push(histRow);
    }

    // 2. Equipos de Electrónica (1 fila de préstamo por unidad)
    for (const { row, req, libres } of validatedElectronica) {
      for (let i = 0; i < req.cantidad; i++) {
        const inserted = await insertDynamicRow(client, 'prestamos', {
          placa_activo: row.placa,
          solicitante: custodio,
          solicitante_documento: documento,
          sede,
          motivo: motivoPrestamo,
          fecha_salida: fechaSalida,
          fecha_devolucion_esperada: fechaDevolucion,
          estado: 'Activo',
          tipo_item: 'electronica',
          cantidad: 1,
        });
        prestamosCreados.push(inserted);
      }

      if (libres - req.cantidad <= 0) {
        await client.query(
          `UPDATE equipos_electronica SET estado = 'En Préstamo' WHERE LOWER(placa) = LOWER($1)`,
          [row.placa]
        );
      }

      const histRow = await writeHistorialSafeTx(client, insertDynamicRow, {
        tipo: 'Préstamo',
        elemento: row.nombre || `Equipo Electrónica (${row.placa})`,
        elemento_nombre: row.nombre || `Equipo Electrónica (${row.placa})`,
        id_referencia: row.placa,
        placa_o_id: row.placa,
        codigo: row.placa,
        cantidad: req.cantidad,
        responsable: custodio,
        documento_responsable: documento,
        sede,
        motivo: motivoPrestamo,
        detalles: motivoPrestamo,
        fecha: nowIso,
      });
      if (histRow) historialRegistrado.push(histRow);
    }

    // 3. Mobiliario (1 fila de préstamo por unidad)
    for (const { row, req } of validatedMobiliario) {
      for (let i = 0; i < req.cantidad; i++) {
        try {
          await client.query('SAVEPOINT sp_mob_prestamo');
          const inserted = await insertDynamicRow(client, 'prestamos', {
            placa_activo: row.placa,
            solicitante: custodio,
            solicitante_documento: documento,
            sede,
            motivo: motivoPrestamo,
            fecha_salida: fechaSalida,
            fecha_devolucion_esperada: fechaDevolucion,
            estado: 'Activo',
            tipo_item: 'mobiliario',
            cantidad: 1,
          });
          await client.query('RELEASE SAVEPOINT sp_mob_prestamo');
          prestamosCreados.push(inserted);
        } catch (mobErr) {
          try {
            await client.query('ROLLBACK TO SAVEPOINT sp_mob_prestamo');
          } catch (_) {}
          await client.query('ROLLBACK');
          const msgFk = mobErr?.code === '23503'
            ? `La tabla prestamos tiene una restricción de llave foránea hacia activos que impide registrar "${row.nombre}" (${row.placa}).`
            : (mobErr?.message || `No fue posible registrar el préstamo de mobiliario "${row.nombre}" (${row.placa}).`);
          return {
            status: 409,
            payload: {
              success: false,
              code: 'MOBILIARIO_PRESTAMO_CONSTRAINT',
              failedItem: req,
              message: msgFk,
            },
          };
        }
      }

      const histRow = await writeHistorialSafeTx(client, insertDynamicRow, {
        tipo: 'Préstamo',
        elemento: row.nombre || `Mobiliario (${row.placa})`,
        elemento_nombre: row.nombre || `Mobiliario (${row.placa})`,
        id_referencia: row.placa,
        placa_o_id: row.placa,
        codigo: row.placa,
        cantidad: req.cantidad,
        responsable: custodio,
        documento_responsable: documento,
        sede,
        motivo: motivoPrestamo,
        detalles: motivoPrestamo,
        fecha: nowIso,
      });
      if (histRow) historialRegistrado.push(histRow);
    }

    // 4. Consumibles + Papelería (Remisión agrupada única)
    let remisionCreada = null;
    let remTotalItems = 0;
    let remTotalUnidades = 0;
    let remCodigoGenerado = null;
    if (validatedConsumibles.length > 0 || validatedPapeleria.length > 0) {
      const remision_id = await generateUniqueRemisionId(client);
      remCodigoGenerado = remision_id;
      const itemsProcesados = [];
      let totalUnidadesEntrega = 0;

      for (const { row, req } of validatedConsumibles) {
        const nombreMat = row.material || req.nombre || `Consumible (${row.id})`;
        const updRes = await client.query(
          `UPDATE consumibles
           SET disponible = GREATEST(0, disponible - $1)
           WHERE LOWER(id) = LOWER($2)
           RETURNING *`,
          [req.cantidad, row.id]
        );

        await client.query(
          `INSERT INTO entregas_consumibles
           (remision_id, material_id, material_nombre, cantidad, responsable, sede, proyecto_motivo, tipo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'Consumido')`,
          [remision_id, row.id, nombreMat, req.cantidad, custodio, sede, motivoEntrega]
        );

        totalUnidadesEntrega += req.cantidad;
        itemsProcesados.push({
          material_id: row.id,
          nombre: nombreMat,
          categoria: 'consumibles',
          cantidad: req.cantidad,
          stock_restante: updRes.rows[0]?.disponible ?? null,
        });

        const histRow = await writeHistorialSafeTx(client, insertDynamicRow, {
          tipo: 'Entrega',
          elemento: nombreMat,
          elemento_nombre: nombreMat,
          id_referencia: row.id,
          placa_o_id: row.id,
          codigo: row.id,
          cantidad: req.cantidad,
          responsable: custodio,
          documento_responsable: documento,
          sede,
          motivo: motivoEntrega,
          detalles: motivoEntrega,
          fecha: nowIso,
        });
        if (histRow) historialRegistrado.push(histRow);
      }

      for (const { row, req } of validatedPapeleria) {
        const nombreMat = row.material || req.nombre || `Papelería (${row.id})`;
        const updRes = await client.query(
          `UPDATE papeleria
           SET disponible = GREATEST(0, disponible - $1)
           WHERE LOWER(id) = LOWER($2)
           RETURNING *`,
          [req.cantidad, row.id]
        );

        // Si entregas_consumibles tiene FK hacia consumibles(id), guardamos material_id = NULL como respaldo
        try {
          await client.query('SAVEPOINT sp_ent_pap');
          await client.query(
            `INSERT INTO entregas_consumibles
             (remision_id, material_id, material_nombre, cantidad, responsable, sede, proyecto_motivo, tipo)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'Consumido')`,
            [remision_id, row.id, nombreMat, req.cantidad, custodio, sede, motivoEntrega]
          );
          await client.query('RELEASE SAVEPOINT sp_ent_pap');
        } catch (entErr) {
          try {
            await client.query('ROLLBACK TO SAVEPOINT sp_ent_pap');
          } catch (_) {}
          if (entErr?.code === '23503') {
            await client.query(
              `INSERT INTO entregas_consumibles
               (remision_id, material_id, material_nombre, cantidad, responsable, sede, proyecto_motivo, tipo)
               VALUES ($1, NULL, $2, $3, $4, $5, $6, 'Consumido')`,
              [remision_id, `[${row.id}] ${nombreMat}`, req.cantidad, custodio, sede, motivoEntrega]
            );
          } else {
            throw entErr;
          }
        }

        totalUnidadesEntrega += req.cantidad;
        itemsProcesados.push({
          material_id: row.id,
          nombre: nombreMat,
          categoria: 'papeleria',
          cantidad: req.cantidad,
          stock_restante: updRes.rows[0]?.disponible ?? null,
        });

        const histRow = await writeHistorialSafeTx(client, insertDynamicRow, {
          tipo: 'Entrega',
          elemento: nombreMat,
          elemento_nombre: nombreMat,
          id_referencia: row.id,
          placa_o_id: row.id,
          codigo: row.id,
          cantidad: req.cantidad,
          responsable: custodio,
          documento_responsable: documento,
          sede,
          motivo: motivoEntrega,
          detalles: motivoEntrega,
          fecha: nowIso,
        });
        if (histRow) historialRegistrado.push(histRow);
      }

      const remRes = await client.query(
        `INSERT INTO remisiones_consumibles
         (remision_id, codigo_acta, fecha_entrega, responsable_recibe, sede, proyecto, motivo, items, total_items, total_unidades)
         VALUES ($1, $2, NOW(), $3, $4, $5, $6, $7::jsonb, $8, $9)
         RETURNING *`,
        [
          remision_id,
          remision_id,
          custodio,
          sede,
          proyecto,
          motivoBase || motivoEntrega,
          JSON.stringify(itemsProcesados),
          itemsProcesados.length,
          totalUnidadesEntrega,
        ]
      );
      remisionCreada = remRes.rows[0] || null;
      remTotalItems = itemsProcesados.length;
      remTotalUnidades = totalUnidadesEntrega;
    }

    await client.query('COMMIT');

    return {
      status: 201,
      payload: {
        success: true,
        message: 'Operación multi-categoría registrada exitosamente.',
        data: {
          prestamos: prestamosCreados,
          remision: remisionCreada,
          resumen: {
            totalPrestamos: prestamosCreados.length,
            totalEntregasItems: remisionCreada?.total_items ?? remTotalItems,
            totalEntregasUnidades: remisionCreada?.total_unidades ?? remTotalUnidades,
            codigoRemision: remisionCreada?.codigo_acta || remisionCreada?.remision_id || remCodigoGenerado,
          },
        },
        ...(historialRegistrado.length > 0 ? { historial_registrado: historialRegistrado } : {}),
      },
    };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {}
    throw err;
  }
}
