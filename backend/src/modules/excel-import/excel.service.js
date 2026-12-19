import * as XLSX from 'xlsx';
import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { parsePage } from '../../utils/http.js';
import { findOrCreateProduct, createLine, setGodownLocation, defaultGodownId } from '../inventory/inventory.service.js';
import { readWorkbook, cleanRow, identityKey, isBlankRow, cellsByMapping, detectMapping, FIELDS } from './excel.rows.js';
import { TEMPLATE_HEADERS } from './excel.fields.js';

const loadPartners = async (db = { query }) =>
  new Map((await db.query('select id, name from partners where is_active')).rows.map((p) => [p.name.trim().toLowerCase(), p.id]));

/** Classify rows: invalid / new / duplicate in the database / repeated inside the file. Mutates and returns `parsed`. */
const analyzeRows = async (parsed) => {
  const codes = [...new Set(parsed.map((p) => p.data.item_code).filter(Boolean).map((c) => c.toLowerCase()))];
  const existing = new Map();
  if (codes.length) {
    const { rows } = await query(
      `select lower(btrim(item_code)) a, lower(btrim(partner_name)) b, lower(btrim(coalesce(brand,''))) c,
              lower(btrim(coalesce(type,''))) d, lower(btrim(coalesce(gen_number,''))) e, shop_qty, godown_qty, rate, cost
       from v_inventory where lower(btrim(item_code)) = any($1)`, [codes]);
    rows.forEach((x) => existing.set([x.a, x.b, x.c, x.d, x.e].join('|'), x));
  }
  const seen = new Map();
  for (const p of parsed) {
    const key = identityKey(p.data);
    p.status = 'new'; delete p.existing; delete p.duplicateOfRow;
    if (p.errors.length) p.status = 'invalid';
    else {
      if (existing.has(key)) { p.status = 'duplicate_db'; p.existing = existing.get(key); }
      if (seen.has(key)) { p.status = p.status === 'duplicate_db' ? 'duplicate_db' : 'duplicate_file'; p.duplicateOfRow = seen.get(key); }
      else seen.set(key, p.rowNumber);
    }
  }
  const count = (st) => parsed.filter((p) => p.status === st).length;
  return { total: parsed.length, new: count('new'), duplicateDb: count('duplicate_db'), duplicateFile: count('duplicate_file'),
    invalid: count('invalid'), withWarnings: parsed.filter((p) => p.warnings.length && !p.errors.length).length };
};

/** Parse the upload, validate every row and flag duplicates (in the file and in the database). Nothing is written. */
export const preview = async (buffer, fileName, mappingOverride) => {
  const wb = readWorkbook(buffer);
  if (!wb) throw ApiError.badRequest('This file could not be read as an Excel workbook');
  if (!wb.headers.length) throw ApiError.badRequest('The first sheet is empty');
  const mapping = mappingOverride || detectMapping(wb.headers);
  const unmapped = FIELDS.filter((f) => f.required && (mapping[f.key] === null || mapping[f.key] === undefined)).map((f) => f.label);

  const partnersByName = await loadPartners();
  const parsed = [];
  for (const r of wb.rows) {
    if (isBlankRow(r.cells)) continue;
    const { data, errors, warnings } = cleanRow(cellsByMapping(r.cells, mapping), { partnersByName });
    parsed.push({
      rowNumber: r.rowNumber,
      raw: Object.fromEntries(wb.headers.map((h, i) => [h || `Column ${i + 1}`, r.cells[i] ?? null]).filter(([, v]) => v !== null)),
      data, errors, warnings,
    });
  }
  const summary = await analyzeRows(parsed);
  return {
    fileName, sheetName: wb.sheetName, headers: wb.headers, mapping, unmappedRequired: unmapped,
    fields: FIELDS.map(({ key, label, required }) => ({ key, label, required: !!required })),
    rows: parsed, summary,
  };
};

/** Re-validate rows after the operator corrected values in the browser (no file needed). */
export const validateRows = async (rows) => {
  const partnersByName = await loadPartners();
  const parsed = rows.map((r) => {
    const { data, errors, warnings } = cleanRow(r.data || {}, { partnersByName });
    return { rowNumber: r.rowNumber, raw: r.raw || {}, data, errors, warnings };
  });
  const summary = await analyzeRows(parsed);
  return { rows: parsed, summary };
};

const lookupLine = async (client, d, partnerId, godownId) => (await client.query(
  `select pi.id as inventory_id, pr.id as product_id, pi.quantity as shop_qty, coalesce(gi.quantity,0) as godown_qty
   from products pr join partner_inventory pi on pi.product_id = pr.id and pi.partner_id = $5
   left join godown_inventory gi on gi.partner_inventory_id = pi.id and gi.godown_id = $6
   where lower(btrim(pr.item_code)) = lower(btrim($1)) and lower(btrim(coalesce(pr.brand,''))) = lower(btrim($2))
     and lower(btrim(coalesce(pr.type,''))) = lower(btrim($3)) and lower(btrim(coalesce(pr.gen_number,''))) = lower(btrim($4))`,
  [d.item_code, d.brand || '', d.type || '', d.gen_number || '', partnerId, godownId])).rows[0];

const move = (client, inv, location, godownId, delta, vendorId, note, userId) =>
  delta === 0 ? null : client.query('select adjust_stock($1)', [JSON.stringify({
    partner_inventory_id: inv, location, godown_id: godownId, delta, movement_type: 'import', vendor_id: vendorId, note, user_id: userId })]);

/** Import rows. Each row runs in its own savepoint so one bad row never blocks the rest. */
export const importRows = async ({ fileName, strategy, mapping, rows }, user) => withTransaction(async (client) => {
  await client.query("select pg_advisory_xact_lock(hashtext('raza-excel-import'))");
  const partners = await loadPartners(client);
  const godownId = await defaultGodownId(client);
  const vendorCache = new Map();
  const vendorId = async (name) => {
    if (!name) return null;
    const k = name.toLowerCase();
    if (vendorCache.has(k)) return vendorCache.get(k);
    let r = await client.query('select id from vendors where lower(btrim(name)) = lower(btrim($1))', [name]);
    if (!r.rows[0]) r = await client.query('insert into vendors(name) values ($1) returning id', [name]);
    vendorCache.set(k, r.rows[0].id);
    return r.rows[0].id;
  };

  const imp = (await client.query(
    `insert into excel_imports(file_name, duplicate_strategy, total_rows, mapping, original_rows, imported_by, imported_by_name)
     values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [fileName, strategy, rows.length, JSON.stringify(mapping ?? null),
     JSON.stringify(rows.map((r) => ({ row: r.rowNumber, ...r.raw }))), user.id, user.fullName || user.email])).rows[0].id;

  let success = 0; let failed = 0; let skipped = 0; let created = 0; let updated = 0;
  const errors = [];
  const fail = async (r, message) => {
    failed += 1; errors.push({ rowNumber: r.rowNumber, message });
    await client.query('insert into excel_import_errors(import_id, row_number, message, row_data) values ($1,$2,$3,$4)',
      [imp, r.rowNumber, message, JSON.stringify(r.raw ?? r.data ?? {})]);
  };

  for (const r of rows) {
    if (r.skip) { skipped += 1; continue; }
    const { data: d, errors: rowErrors } = cleanRow(r.data || {}, { partnersByName: partners });
    if (rowErrors.length) { await fail(r, rowErrors.join('; ')); continue; }
    // vendors are resolved outside the row savepoint so a cached vendor id can never point at a rolled-back insert
    let vId;
    try { vId = await vendorId(d.vendor); } catch (err) { await fail(r, err.message); continue; }
    await client.query('savepoint row_sp');
    try {
      const partnerId = partners.get(d.partner.toLowerCase());
      const line = await lookupLine(client, d, partnerId, godownId);
      if (line) {
        if (strategy === 'skip') { skipped += 1; await client.query('release savepoint row_sp'); continue; }
        await client.query(
          `update products set description = coalesce($2, description), size_id = coalesce($3, size_id), size_od = coalesce($4, size_od),
             size_wt = coalesce($5, size_wt), size_th = coalesce($6, size_th) where id = $1`,
          [line.product_id, d.description, d.size_id, d.size_od, d.size_wt, d.size_th]);
        await client.query(
          `update partner_inventory set part2 = coalesce($2, part2), rate = coalesce($3, rate), cost = coalesce($4, cost),
             shop_location = coalesce($5, shop_location), vendor_id = coalesce($6, vendor_id) where id = $1`,
          [line.inventory_id, d.part2, d.rate, d.cost, d.shop_location, vId]);
        const note = `Excel import (${fileName}): ${strategy === 'add' ? 'added to' : 'set'} existing stock`;
        if (d.quantity !== null) await move(client, line.inventory_id, 'shop', null, strategy === 'add' ? d.quantity : d.quantity - line.shop_qty, vId, note, user.id);
        if (d.godown_qty !== null) await move(client, line.inventory_id, 'godown', godownId, strategy === 'add' ? d.godown_qty : d.godown_qty - line.godown_qty, vId, note, user.id);
        if (d.godown_location) await setGodownLocation(client, line.inventory_id, godownId, d.godown_location);
        updated += 1;
      } else {
        const { product } = await findOrCreateProduct(client, d);
        await createLine(client, {
          product_id: product.id, partner_id: partnerId, part2: d.part2, rate: d.rate ?? 0, cost: d.cost ?? 0,
          shop_location: d.shop_location, vendor_id: vId, shop_qty: d.quantity ?? 0, godown_qty: d.godown_qty ?? 0,
          godown_id: godownId, godown_location: d.godown_location,
        }, user.id, { type: 'import', note: `Excel import (${fileName})` });
        created += 1;
      }
      await client.query('release savepoint row_sp');
      success += 1;
    } catch (err) {
      await client.query('rollback to savepoint row_sp');
      await fail(r, err.message);
    }
  }

  await client.query('update excel_imports set success_rows=$2, failed_rows=$3, skipped_rows=$4 where id=$1', [imp, success, failed, skipped]);
  await client.query(`insert into audit_logs(user_id, action, entity, entity_id, details) values ($1,'excel.import','excel_imports',$2,$3)`,
    [user.id, imp, JSON.stringify({ fileName, strategy, success, failed, skipped, created, updated })]);
  return { importId: imp, fileName, total: rows.length, success, created, updated, failed, skipped, errors };
});

export const history = async (f = {}) => {
  const { page, limit, offset } = parsePage(f, { defaultLimit: 20 });
  const { rows } = await query(
    `select id, file_name, duplicate_strategy, total_rows, success_rows, failed_rows, skipped_rows, imported_by_name, created_at,
            count(*) over() as _total from excel_imports order by created_at desc limit $1 offset $2`, [limit, offset]);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};

export const historyDetail = async (id) => {
  const imp = (await query('select id, file_name, duplicate_strategy, total_rows, success_rows, failed_rows, skipped_rows, mapping, imported_by_name, created_at from excel_imports where id = $1', [id])).rows[0];
  if (!imp) throw ApiError.notFound('Import not found');
  const errors = (await query('select row_number, message, row_data from excel_import_errors where import_id = $1 order by row_number', [id])).rows;
  return { ...imp, errors };
};

/** The untouched rows that were uploaded, as a spreadsheet. */
export const originalAsXlsx = async (id) => {
  const r = (await query('select file_name, original_rows from excel_imports where id = $1', [id])).rows[0];
  if (!r) throw ApiError.notFound('Import not found');
  const ws = XLSX.utils.json_to_sheet(r.original_rows || []);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Original rows');
  return { buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), fileName: r.file_name };
};

export const templateXlsx = () => {
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS]);
  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({ wch: Math.max(10, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};
