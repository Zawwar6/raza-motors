import * as XLSX from 'xlsx';
import { FIELDS, detectMapping } from './excel.fields.js';

export const readWorkbook = (buffer) => {
  let wb;
  try { wb = XLSX.read(buffer, { type: 'buffer', cellDates: false }); } catch { return null; }
  const name = wb.SheetNames[0];
  if (!name) return null;
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true, blankrows: true });
  const headerIdx = aoa.findIndex((r) => r.some((c) => c !== null && String(c).trim() !== ''));
  if (headerIdx < 0) return { sheetName: name, headers: [], rows: [] };
  const headers = aoa[headerIdx].map((h) => (h === null ? '' : String(h)));
  const rows = aoa.slice(headerIdx + 1).map((cells, i) => ({ rowNumber: headerIdx + 2 + i, cells }));
  return { sheetName: name, headers, rows, sheetNames: wb.SheetNames };
};

const text = (v) => {
  if (v === null || v === undefined) return null;
  const s = (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(v)) : String(v)).replace(/\s+/g, ' ').trim();
  return s === '' ? null : s;
};
const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return { value: null };
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) ? { value: n } : { invalid: true };
};

/** Turn a { field: rawValue } object into typed data + errors + warnings. Used by preview AND import (never trust the client). */
export const cleanRow = (cells, { partnersByName }) => {
  const d = {};
  for (const f of ['item_code', 'partner', 'description', 'brand', 'gen_number', 'type', 'size_id', 'size_od', 'size_wt', 'size_th',
    'part2', 'shop_location', 'vendor', 'godown_location']) d[f] = text(cells[f]);
  const errors = []; const warnings = [];

  for (const [key, label, integer] of [['rate', 'Rate', false], ['cost', 'Cost', false], ['quantity', 'Quantity', true], ['godown_qty', 'Godown quantity', true]]) {
    const r = num(cells[key]);
    if (r.invalid) { errors.push(`${label} is not a valid number`); d[key] = null; continue; }
    if (r.value !== null && r.value < 0) errors.push(`${label} cannot be negative`);
    if (r.value !== null && integer && !Number.isInteger(r.value)) errors.push(`${label} must be a whole number`);
    d[key] = r.value;
  }
  if (!d.item_code) errors.push('Item code is missing');
  if (!d.partner) errors.push('Partner is missing');
  else if (!partnersByName.has(d.partner.toLowerCase())) errors.push(`Unknown partner "${d.partner}"`);
  if (!d.description) warnings.push('Description is missing');
  if (!d.brand) warnings.push('Brand is missing');
  if (!d.gen_number) warnings.push('Genuine number is missing');
  if (d.rate === null) warnings.push('Rate is missing (will be 0)');
  if (d.cost === null) warnings.push('Cost is missing (will be 0)');
  if (!d.vendor) warnings.push('Vendor is missing');
  if (d.rate !== null && d.cost !== null && d.rate < d.cost) warnings.push('Rate is lower than cost');
  return { data: d, errors, warnings };
};

export const identityKey = (d) =>
  [d.item_code, d.partner, d.brand, d.type, d.gen_number].map((x) => String(x ?? '').trim().toLowerCase()).join('|');

export const isBlankRow = (cells) => cells.every((c) => c === null || String(c).trim() === '');

/** Pull field values out of a row of cells using the column mapping. */
export const cellsByMapping = (cells, mapping) =>
  Object.fromEntries(FIELDS.map((f) => [f.key, mapping[f.key] === null || mapping[f.key] === undefined ? null : cells[mapping[f.key]] ?? null]));

export { detectMapping, FIELDS };
