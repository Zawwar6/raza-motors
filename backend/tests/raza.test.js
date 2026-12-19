import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resetDatabase, startApp, query, closePool } from './helpers.js';

let app; let call;
const ctx = {};
const inv = async (item, partner, brand, type) => {
  const { rows } = await query(
    'select * from v_inventory where item_code = $1 and lower(partner_name) = lower($2) and brand = $3 and ($4::text is null or type = $4)', [item, partner, brand, type ?? null]);
  assert.equal(rows.length, 1, `inventory line ${item}/${partner}/${brand}/${type}`);
  return rows[0];
};
const stock = async (id) => (await query('select shop_qty, godown_qty from v_inventory where inventory_id = $1', [id])).rows[0];
const key = () => `test-${Math.random().toString(36).slice(2)}-${Date.now()}`;
const IMPORT_FIELDS = ['item_code', 'partner', 'description', 'brand', 'gen_number', 'type', 'size_id', 'size_od', 'size_wt', 'size_th', 'part2', 'rate', 'quantity', 'shop_location', 'cost', 'vendor', 'godown_qty', 'godown_location'];
const row = (n, o) => ({ rowNumber: n, raw: { ...o }, data: { ...Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null])), ...o } });

before(async () => { await resetDatabase(); app = await startApp(); call = app.call; });
after(async () => { await app.close(); await closePool(); });

describe('authentication', () => {
  it('health is public, everything else needs a valid token', async () => {
    assert.equal((await call('GET', '/api/health', null, { token: null })).status, 200);
    assert.equal((await call('GET', '/api/products', null, { token: null })).status, 401);
    assert.equal((await call('GET', '/api/products', null, { token: 'wrong' })).status, 401);
    const me = await call('GET', '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.role, 'admin');
  });
});

describe('Excel import (real ZAWWAR.xlsx)', () => {
  it('previews the real file: detects misspelled headers, trims values, skips the blank row', async () => {
    const fd = new FormData();
    fd.append('file', new Blob([readFileSync(new URL('./fixtures/ZAWWAR.xlsx', import.meta.url))]), 'ZAWWAR.xlsx');
    const r = await call('POST', '/api/excel/preview', fd);
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.data.rows.length, 6);
    assert.deepEqual(r.data.unmappedRequired, []);
    assert.ok(Object.values(r.data.mapping).every((v) => v !== null), 'every column mapped');
    assert.equal(r.data.summary.new, 6);
    assert.equal(r.data.summary.invalid, 0);
    assert.equal(r.data.rows[0].data.partner, 'SALMAN');          // 'SALMAN ' trimmed
    assert.equal(r.data.rows[0].data.item_code, '42607');
    assert.equal(r.data.rows[0].data.godown_location, 'A2');      // 'GODWON LOCATION' misspelling mapped
    assert.equal(r.data.rows[1].data.godown_qty, 150);            // 'GODOWN  QTY' double-space mapped
    ctx.preview = r.data;
  });

  it('imports all rows, creates vendors, records import movements and history', async () => {
    const r = await call('POST', '/api/excel/import', {
      fileName: 'ZAWWAR.xlsx', strategy: 'skip', mapping: ctx.preview.mapping,
      rows: ctx.preview.rows.map((x) => ({ rowNumber: x.rowNumber, raw: x.raw, data: x.data })),
    });
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.data.success, 6); assert.equal(r.data.failed, 0);
    assert.equal((await query('select count(*)::int c from vendors')).rows[0].c, 4);   // DTZ, UR, TBC, TQ
    assert.equal((await query("select count(*)::int c from stock_movements where movement_type='import'")).rows[0].c, 12);
    const h = await call('GET', '/api/excel/import-history');
    assert.equal(h.data[0].file_name, 'ZAWWAR.xlsx'); assert.equal(h.data[0].success_rows, 6);
    const orig = await call('GET', `/api/excel/import-history/${h.data[0].id}/original`, null, { raw: true });
    assert.equal(orig.status, 200);
  });

  it('preserves original values and keeps shop and godown quantities as separate buckets', async () => {
    const irfan = await inv('32478', 'Irfan', 'NOK', 'HTC');
    assert.equal(irfan.shop_qty, 350); assert.equal(irfan.godown_qty, 150);
    assert.equal(irfan.shop_location, 'A5'); assert.equal(irfan.godown_location, 'A3');
    assert.equal(irfan.part2, 'AHH001'); assert.equal(irfan.gen_number, '80327-32478'); assert.equal(irfan.cost, 175);
    const p = (await query("select * from products where item_code='42607'")).rows[0];
    assert.equal(p.size_id, '42'); assert.equal(p.size_od, '60'); assert.equal(p.description, 'TIMINH HL');
  });

  it('handles duplicates: skip / update / add, in-file duplicates and invalid rows', async () => {
    const salman = await inv('42607', 'Salman', 'NOK', 'TC');
    const base = { item_code: '42607', partner: 'Salman', description: 'TIMINH HL', brand: 'NOK', gen_number: '90311-42003', type: 'TC', rate: 200, cost: 170, vendor: 'DTZ' };
    const run = (strategy, extra, rows) => call('POST', '/api/excel/import', { fileName: 'dups.xlsx', strategy, rows: rows || [row(2, { ...base, ...extra })] });
    let r = await run('skip', { quantity: 999 });
    assert.equal(r.data.skipped, 1); assert.equal((await stock(salman.inventory_id)).shop_qty, 500);
    r = await run('add', { quantity: 10, godown_qty: 5 });
    assert.equal(r.data.updated, 1);
    assert.deepEqual(await stock(salman.inventory_id), { shop_qty: 510, godown_qty: 105 });
    assert.equal((await inv('42607', 'Salman', 'NOK', 'TC')).rate, 200);
    r = await run('update', { quantity: 500, godown_qty: 100 });
    assert.deepEqual(await stock(salman.inventory_id), { shop_qty: 500, godown_qty: 100 });
    // same item code but different brand/type = a separate product, not a merge
    r = await run('skip', {}, [row(2, { ...base, brand: 'CHINA', type: 'TC', quantity: 20, godown_qty: 0 })]);
    assert.equal(r.data.created, 1);
    assert.equal((await query("select count(*)::int c from products where item_code='42607'")).rows[0].c, 2);
    // in-file duplicate + invalid rows
    r = await run('skip', {}, [
      row(2, { item_code: '99001', partner: 'Zawwar', description: 'TEST', brand: 'X', rate: 10, cost: 5, quantity: 4 }),
      row(3, { item_code: '99001', partner: 'Zawwar', description: 'TEST', brand: 'X', rate: 10, cost: 5, quantity: 8 }),
      row(4, { item_code: '99002', partner: 'Nobody', quantity: 1 }),
      row(5, { item_code: '99003', partner: 'Irfan', quantity: -3, rate: 'abc' }),
      { ...row(6, { item_code: '99004', partner: 'Irfan', quantity: 1 }), skip: true },
    ]);
    assert.equal(r.data.created, 1); assert.equal(r.data.skipped, 2); assert.equal(r.data.failed, 2);
    assert.match(r.data.errors[0].message, /Unknown partner/);
    assert.equal((await query("select count(*)::int c from products where item_code in ('99002','99003','99004')")).rows[0].c, 0);
  });
});

describe('Excel row correction', () => {
  it('re-validates corrected rows without re-uploading the file', async () => {
    const bad = row(2, { item_code: 'FIX-1', partner: 'Salmaan', brand: 'X', rate: 5, cost: 3, quantity: 2 });
    let r = await call('POST', '/api/excel/validate', { rows: [bad] });
    assert.equal(r.data.rows[0].status, 'invalid'); assert.match(r.data.rows[0].errors[0], /Unknown partner/);
    r = await call('POST', '/api/excel/validate', { rows: [{ ...bad, data: { ...bad.data, partner: 'Salman' } }] });
    assert.equal(r.data.rows[0].status, 'new'); assert.equal(r.data.summary.invalid, 0);
    const dup = await call('POST', '/api/excel/validate', { rows: [row(2, { item_code: '42607', partner: 'Salman', brand: 'NOK', type: 'TC', gen_number: '90311-42003' })] });
    assert.equal(dup.data.rows[0].status, 'duplicate_db');
  });
});

describe('smart search', () => {
  it('Scenario 1: item code 32478 returns every partner/brand variation', async () => {
    const r = await call('GET', '/api/products/search?q=32478');
    assert.equal(r.data.length, 3);
    const s = r.data.map((x) => `${x.partner_name}/${x.brand}`).sort();
    assert.deepEqual(s, ['Irfan/NOK', 'Salman/CHINA', 'Zawwar/NOK']);
  });
  it('Scenario 2: genuine number 80327-32478, also without the dash and in lower case', async () => {
    assert.equal((await call('GET', '/api/products/search?q=80327-32478')).data.length, 3);
    assert.equal((await call('GET', '/api/products/search?q=8032732478')).data.length, 3);
    assert.equal((await call('GET', '/api/products/search?q=80327-4205')).data.length, 2);
  });
  it('Scenario 3: PART2 (partial, case-insensitive) and filters / suggestions', async () => {
    const r = await call('GET', '/api/products/search?q=aee001');
    assert.equal(r.data.length, 1); assert.equal(r.data[0].partner_name, 'Zawwar');
    assert.equal((await call('GET', '/api/products/search?q=32478&partnerId=' + r.data[0].partner_id)).data.length, 1);
    assert.equal((await call('GET', '/api/products/search?q=32478&brand=nok')).data.length, 2);
    const sg = await call('GET', '/api/products/suggest?q=3247');
    assert.ok(sg.data.some((x) => x.value === '32478'));
  });
  it('does not search description unless asked', async () => {
    assert.equal((await call('GET', '/api/products/search?q=AXLE')).data.length, 0);
    assert.equal((await call('GET', '/api/products/search?q=AXLE&includeDescription=true')).data.length, 2);
  });
});

describe('products', () => {
  it('allows same item code with different identity, rejects exact duplicate for same partner', async () => {
    const partners = (await call('GET', '/api/partners')).data;
    const irfan = partners.find((p) => p.name === 'Irfan');
    const body = { item_code: '32478', brand: 'NOK', type: 'TC', gen_number: '80327-32478', description: 'TIMING ST308', partner_id: irfan.id, rate: 185, cost: 170, shop_qty: 5 };
    const a = await call('POST', '/api/products', body);
    assert.equal(a.status, 201, JSON.stringify(a));
    assert.equal(a.data.product_reused, true);       // same identity as Zawwar's TC product: shares the product, own stock line
    const dup = await call('POST', '/api/products', body);
    assert.equal(dup.status, 409);
    const other = await call('POST', '/api/products', { ...body, brand: 'KOYO' });
    assert.equal(other.status, 201); assert.equal(other.data.product_reused, false);
  });
  it('blocks deleting products that still have stock; deletes empty never-used products; archives used ones', async () => {
    const p = (await query("select id from products where item_code='42607' and brand='NOK'")).rows[0];
    assert.equal((await call('DELETE', `/api/products/${p.id}`)).status, 409);
    const irfan = (await call('GET', '/api/partners')).data.find((x) => x.name === 'Irfan');
    const fresh = await call('POST', '/api/products', { item_code: 'ZZ-EMPTY', partner_id: irfan.id, rate: 1, cost: 1 });
    const del = await call('DELETE', `/api/products/${fresh.data.product_id}`);
    assert.equal(del.data.deleted, true);
    const used = await call('POST', '/api/products', { item_code: 'ZZ-USED', partner_id: irfan.id, rate: 1, cost: 1, shop_qty: 2 });
    await call('POST', '/api/inventory/adjust', { partner_inventory_id: used.data.inventory_id, location: 'shop', movement_type: 'stock_out', quantity: 2 });
    const arch = await call('DELETE', `/api/products/${used.data.product_id}`);
    assert.equal(arch.data.archived, true);
  });
});

describe('billing, stock deduction and cancellation', () => {
  it('Scenario 4+5: one invoice with items from all three partners deducts each partner/bucket', async () => {
    ctx.salman = await inv('42607', 'Salman', 'NOK', 'TC');
    ctx.irfan = await inv('32478', 'Irfan', 'NOK', 'HTC');
    ctx.zawwar = await inv('32478', 'Zawwar', 'NOK', 'TC');
    ctx.customer = (await call('POST', '/api/customers', { name: 'Ali Traders', phone: '0300-1234567' })).data;
    ctx.saleKey = key();
    ctx.salePayload = {
      customer_id: ctx.customer.id, idempotency_key: ctx.saleKey, discount: 35, amount_paid: 2000, payment_method: 'Cash',
      items: [
        { partner_inventory_id: ctx.salman.inventory_id, location: 'shop', quantity: 5, unit_price: 175 },
        { partner_inventory_id: ctx.irfan.inventory_id, location: 'shop', quantity: 3, unit_price: 190, discount: 10 },
        { partner_inventory_id: ctx.zawwar.inventory_id, location: 'godown', quantity: 10, unit_price: 180 },
      ],
    };
    const r = await call('POST', '/api/billing/create', ctx.salePayload);
    assert.equal(r.status, 201, JSON.stringify(r));
    assert.match(r.data.invoice_no, /^RM-\d{4}-0001$/);
    ctx.sale = r.data;
    assert.deepEqual(await stock(ctx.salman.inventory_id), { shop_qty: 495, godown_qty: 100 });
    assert.deepEqual(await stock(ctx.irfan.inventory_id), { shop_qty: 347, godown_qty: 150 });
    // Scenario 7: Zawwar's godown bucket was used; his shop bucket is untouched
    assert.deepEqual(await stock(ctx.zawwar.inventory_id), { shop_qty: 200, godown_qty: 90 });
    const mv = await query('select movement_type, quantity, location_type from stock_movements where reference_id = $1 order by id', [ctx.sale.id]);
    assert.equal(mv.rows.length, 3); assert.ok(mv.rows.every((m) => m.movement_type === 'sale' && m.quantity < 0));
  });

  it('Scenario 11: totals, discount allocation, payment status and profit are exact', async () => {
    const s = (await call('GET', `/api/sales/${ctx.sale.id}`)).data;
    assert.equal(s.subtotal, 3235); assert.equal(s.discount, 35); assert.equal(s.total, 3200);
    assert.equal(s.amount_paid, 2000); assert.equal(s.balance, 1200); assert.equal(s.payment_status, 'partial');
    const cogs = s.items.reduce((a, i) => a + i.quantity * i.unit_cost, 0);
    assert.equal(cogs, 3075);   // cost at time of sale: 5*170 (cost updated by the earlier 'add' import) + 3*175 + 10*170
    assert.equal(Math.round(s.items.reduce((a, i) => a + i.net_amount, 0) * 100) / 100, 3200);
    assert.equal(Math.round(s.items.reduce((a, i) => a + i.profit, 0) * 100) / 100, 125);
    assert.deepEqual(s.items.map((i) => i.partner_name).sort(), ['Irfan', 'Salman', 'Zawwar']);   // internal view keeps partners
  });

  it('Scenario 6: the customer invoice (JSON and PDF) never shows partner names', async () => {
    const j = await call('GET', `/api/billing/invoices/${ctx.sale.id}`);
    const text = JSON.stringify(j.data).toLowerCase();
    for (const n of ['salman', 'zawwar', 'irfan', 'partner']) assert.ok(!text.includes(n), `invoice JSON leaks "${n}"`);
    assert.equal(j.data.items.length, 3); assert.equal(j.data.customer.name, 'Ali Traders');
    assert.equal(j.data.invoice_type, 'seller');
    const pdf = await call('GET', `/api/billing/invoices/${ctx.sale.id}/pdf`, null, { raw: true });
    assert.equal(pdf.status, 200); assert.match(pdf.headers.get('content-type'), /pdf/);
    writeFileSync('/tmp/invoice.pdf', Buffer.from(await pdf.arrayBuffer()));
    const t = execSync('pdftotext -layout /tmp/invoice.pdf -').toString();
    assert.ok(t.includes(ctx.sale.invoice_no)); assert.ok(t.includes('Raza Motors')); assert.ok(t.includes('Ali Traders'));
    assert.ok(t.includes('3,200.00')); assert.ok(t.includes('1,200.00'));
    for (const n of ['Salman', 'Zawwar', 'Irfan']) assert.ok(!t.includes(n), `PDF leaks ${n}`);
  });

  it('creates retailer invoices separately, saves their type and serves the retailer template', async () => {
    const retailerPayload = {
      invoice_type: 'retailer', idempotency_key: key(),
      items: [{ description: 'Workshop service', amount: 1250 }, { description: 'Replacement part', amount: 325.5 }],
    };
    const movementCount = (await query('select count(*)::int c from stock_movements')).rows[0].c;
    const created = await call('POST', '/api/billing/create', retailerPayload);
    assert.equal(created.status, 201, JSON.stringify(created));
    assert.equal((await query('select count(*)::int c from stock_movements')).rows[0].c, movementCount);
    const saved = await query('select invoice_type, subtotal, total, amount_paid, balance from retailer_invoices where id = $1', [created.data.id]);
    assert.deepEqual(saved.rows[0], { invoice_type: 'retailer', subtotal: 1575.5, total: 1575.5, amount_paid: 0, balance: 1575.5 });

    const invoice = await call('GET', `/api/billing/invoices/${created.data.id}`);
    assert.equal(invoice.data.invoice_type, 'retailer');
    assert.equal(invoice.data.customer, null);
    assert.deepEqual(invoice.data.items, [
      { description: 'Workshop service', amount: 1250 },
      { description: 'Replacement part', amount: 325.5 },
    ]);
    const pdf = await call('GET', `/api/billing/invoices/${created.data.id}/pdf`, null, { raw: true });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get('content-type'), /pdf/);
    writeFileSync('/tmp/retailer-invoice.pdf', Buffer.from(await pdf.arrayBuffer()));
    const pdfText = execSync('pdftotext -layout /tmp/retailer-invoice.pdf -').toString();
    assert.ok(pdfText.includes('RETAILER INVOICE'));
    assert.ok(pdfText.includes('Workshop service'));
    assert.ok(pdfText.includes('1,575.50'));
    assert.ok(!pdfText.includes('Qty'));
    assert.ok(!pdfText.includes('Unit Price'));

    const listing = await call('GET', '/api/billing/invoices?q=Retailer');
    assert.ok(listing.data.some((row) => row.id === created.data.id && row.invoice_type === 'retailer'));
    const duplicate = await call('POST', '/api/billing/create', retailerPayload);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.data.id, created.data.id);
    assert.equal((await query('select count(*)::int c from retailer_invoices')).rows[0].c, 1);

    const updated = await call('PUT', `/api/billing/invoices/${created.data.id}`, {
      sale_date: '2026-01-02',
      items: [{ description: 'Adjusted service', amount: 1300 }],
    });
    assert.equal(updated.status, 200, JSON.stringify(updated));
    const revised = await call('GET', `/api/billing/invoices/${created.data.id}`);
    assert.equal(revised.data.total, 1300);
    assert.deepEqual(revised.data.items, [{ description: 'Adjusted service', amount: 1300 }]);

    const cancelled = await call('POST', `/api/billing/invoices/${created.data.id}/cancel`, { reason: 'Entered in error' });
    assert.equal(cancelled.status, 200);
    assert.equal((await call('GET', `/api/billing/invoices/${created.data.id}`)).data.status, 'cancelled');
    assert.equal((await query('select count(*)::int c from retailer_invoices')).rows[0].c, 1);
    assert.equal((await call('PUT', `/api/billing/invoices/${created.data.id}`, {
      items: [{ description: 'Cannot edit', amount: 1 }],
    })).status, 409);
  });

  it('Scenario 12: duplicate submission returns the same invoice and deducts only once', async () => {
    const r = await call('POST', '/api/billing/create', ctx.salePayload);
    assert.equal(r.status, 200); assert.equal(r.data.duplicate, true); assert.equal(r.data.id, ctx.sale.id);
    assert.equal((await stock(ctx.salman.inventory_id)).shop_qty, 495);
    assert.equal((await query('select count(*)::int c from sales')).rows[0].c, 1);
  });

  it('Scenario 12: overselling is rejected atomically (no sale, no partial deduction, no invoice number burned)', async () => {
    const r = await call('POST', '/api/billing/create', { idempotency_key: key(), amount_paid: 0, customer_id: ctx.customer.id, items: [
      { partner_inventory_id: ctx.salman.inventory_id, location: 'shop', quantity: 1, unit_price: 175 },
      { partner_inventory_id: ctx.irfan.inventory_id, location: 'shop', quantity: 100000, unit_price: 190 }] });
    assert.equal(r.status, 409); assert.match(r.error.message, /Insufficient shop stock/);
    assert.equal((await stock(ctx.salman.inventory_id)).shop_qty, 495);
    assert.equal((await query('select count(*)::int c from sales')).rows[0].c, 1);
    const godownOver = await call('POST', '/api/billing/create', { idempotency_key: key(), customer_id: ctx.customer.id, items: [
      { partner_inventory_id: ctx.zawwar.inventory_id, location: 'godown', quantity: 91, unit_price: 1 }] });
    assert.equal(godownOver.status, 409);
  });

  it('Scenario 12: concurrent sales can never oversell, and concurrent duplicate keys make one invoice', async () => {
    const irfan = (await call('GET', '/api/partners')).data.find((x) => x.name === 'Irfan');
    const p = await call('POST', '/api/products', { item_code: 'RACE-1', brand: 'T', partner_id: irfan.id, rate: 10, cost: 5, shop_qty: 10 });
    const id = p.data.inventory_id;
    const mk = (k, q) => call('POST', '/api/billing/create', { idempotency_key: k, customer_id: ctx.customer.id, amount_paid: 0,
      items: [{ partner_inventory_id: id, location: 'shop', quantity: q, unit_price: 10 }] });
    const results = await Promise.all(Array.from({ length: 6 }, () => mk(key(), 3)));
    assert.equal(results.filter((r) => r.status === 201).length, 3);
    assert.equal(results.filter((r) => r.status === 409).length, 3);
    assert.equal((await stock(id)).shop_qty, 1);
    const same = key();
    const dups = await Promise.all(Array.from({ length: 5 }, () => mk(same, 1)));
    assert.ok(dups.every((r) => [200, 201].includes(r.status)), JSON.stringify(dups.map((d) => d.status)));
    assert.equal(new Set(dups.map((d) => d.data.id)).size, 1);
    assert.equal((await stock(id)).shop_qty, 0);
    assert.equal((await query('select count(*)::int c from sales where idempotency_key = $1', [same])).rows[0].c, 1);
  });

  it('walk-in sales must be paid in full; credit sales need a customer', async () => {
    const items = [{ partner_inventory_id: ctx.salman.inventory_id, location: 'shop', quantity: 1, unit_price: 175 }];
    const bad = await call('POST', '/api/billing/create', { idempotency_key: key(), items, amount_paid: 50 });
    assert.equal(bad.status, 409); assert.match(bad.error.message, /Walk-in/);
    const good = await call('POST', '/api/billing/create', { idempotency_key: key(), items, amount_paid: 175 });
    assert.equal(good.status, 201);
    assert.equal((await call('GET', `/api/billing/invoices/${good.data.id}`)).data.customer.name, 'Walk-in Customer');
  });

  it('records later payments, rejects overpayment, tracks customer balance', async () => {
    let c = (await call('GET', `/api/customers/${ctx.customer.id}`)).data;
    assert.equal(c.outstanding_balance, 1300);   // 1,200 on the first invoice + 100 from the concurrency-test invoices
    const over = await call('POST', `/api/sales/${ctx.sale.id}/payments`, { amount: 5000, method: 'Cash' });
    assert.equal(over.status, 409);
    const pay = await call('POST', `/api/sales/${ctx.sale.id}/payments`, { amount: 200, method: 'Bank Transfer', reference: 'TX1' });
    assert.equal(pay.status, 201); assert.equal(pay.data.balance, 1000);
    const s = (await call('GET', `/api/sales/${ctx.sale.id}`)).data;
    assert.equal(s.payment_status, 'partial'); assert.equal(s.payments.length, 2);
  });

  it('Scenario 8: cancelling restores exact partner + bucket quantities, voids payments, stays idempotent', async () => {
    const c = await call('POST', `/api/sales/${ctx.sale.id}/cancel`, { reason: 'Customer returned goods' });
    assert.equal(c.status, 200, JSON.stringify(c));
    assert.deepEqual(await stock(ctx.salman.inventory_id), { shop_qty: 499, godown_qty: 100 });   // 495 + 5 = 500, minus the 1 walk-in unit sold
    assert.deepEqual(await stock(ctx.irfan.inventory_id), { shop_qty: 350, godown_qty: 150 });
    assert.deepEqual(await stock(ctx.zawwar.inventory_id), { shop_qty: 200, godown_qty: 100 });
    const s = (await call('GET', `/api/sales/${ctx.sale.id}`)).data;
    assert.equal(s.status, 'cancelled'); assert.ok(s.payments.every((p) => p.voided_at));
    assert.equal((await call('POST', `/api/sales/${ctx.sale.id}/cancel`, {})).status, 409);
    assert.equal((await call('POST', `/api/sales/${ctx.sale.id}/payments`, { amount: 1 })).status, 409);
    const rev = await query("select count(*)::int c from stock_movements where reference_id = $1 and movement_type = 'sale_reversal'", [ctx.sale.id]);
    assert.equal(rev.rows[0].c, 3);
  });
});

describe('godown and stock management', () => {
  it('Scenario 7: shop and godown only move through explicit transfers', async () => {
    const z = ctx.zawwar.inventory_id;
    let r = await call('POST', '/api/godowns/transfer', { partner_inventory_id: z, direction: 'shop_to_godown', quantity: 20, godown_location: 'A9' });
    assert.equal(r.status, 200); assert.deepEqual(await stock(z), { shop_qty: 180, godown_qty: 120 });
    r = await call('POST', '/api/godowns/transfer', { partner_inventory_id: z, direction: 'godown_to_shop', quantity: 20 });
    assert.deepEqual(await stock(z), { shop_qty: 200, godown_qty: 100 });
    assert.equal((await call('POST', '/api/godowns/transfer', { partner_inventory_id: z, direction: 'shop_to_godown', quantity: 999 })).status, 409);
    const gi = await call('GET', '/api/godowns/inventory?q=32478');
    assert.ok(gi.data.length >= 2);
    assert.equal((await call('GET', '/api/inventory/movements?inventoryId=' + z)).data.some((m) => m.movement_type === 'transfer_in'), true);
  });

  it('stock-in with optional vendor updates cost; stock-out cannot go negative', async () => {
    const vendor = (await call('POST', '/api/vendors', { name: 'New Supplier Co' })).data;
    const r = await call('POST', '/api/inventory/adjust', { partner_inventory_id: ctx.irfan.inventory_id, location: 'shop', movement_type: 'stock_in', quantity: 50, vendor_id: vendor.id, cost: 177, note: 'Purchase' });
    assert.equal(r.status, 200);
    const after = await inv('32478', 'Irfan', 'NOK', 'HTC');
    assert.equal(after.shop_qty, 400); assert.equal(after.cost, 177); assert.equal(after.vendor_name, 'New Supplier Co');
    const out = await call('POST', '/api/inventory/adjust', { partner_inventory_id: ctx.irfan.inventory_id, location: 'shop', movement_type: 'stock_out', quantity: 5000 });
    assert.equal(out.status, 409);
    const v = (await call('GET', `/api/vendors/${vendor.id}`)).data;
    assert.equal(v.products.length, 1); assert.equal(v.purchases.length, 1);
    assert.equal((await call('DELETE', `/api/vendors/${vendor.id}`)).data.archived, true);
  });
});

describe('customers, expenses, settings', () => {
  it('customers: search, purchase history, walk-in protected', async () => {
    const list = await call('GET', '/api/customers?q=ali');
    assert.equal(list.data.length, 1);
    const w = (await call('GET', '/api/customers?includeWalkIn=true')).data.find((c) => c.is_walk_in);
    assert.equal((await call('PUT', `/api/customers/${w.id}`, { name: 'x' })).status, 400);
    const upd = await call('PUT', `/api/customers/${ctx.customer.id}`, { notes: 'Good payer', address: 'Saddar' });
    assert.equal(upd.data.notes, 'Good payer'); assert.equal(upd.data.name, 'Ali Traders');
  });

  it('expenses and shop settings; invoice reflects edited settings', async () => {
    const cats = (await call('GET', '/api/expenses/categories')).data;
    const e = await call('POST', '/api/expenses', { title: 'Shop rent', category_id: cats[0].id, amount: 100, payment_method: 'Cash' });
    assert.equal(e.status, 201);
    assert.equal((await call('POST', '/api/expenses', { title: 'bad', amount: 0 })).status, 400);
    const list = await call('GET', '/api/expenses');
    assert.equal(list.meta.sum, 100);
    const st = await call('PUT', '/api/settings', { address: 'Shop 5, Karachi', phone: '021-111', invoice_footer: 'No returns after 7 days.' });
    assert.equal(st.status, 200);
    const inv1 = (await call('GET', `/api/billing/invoices/${ctx.sale.id}`)).data;
    assert.equal(inv1.shop.address, 'Shop 5, Karachi'); assert.equal(inv1.shop.invoice_footer, 'No returns after 7 days.');
  });
});

describe('Scenario 10: dashboard and reports reflect completed sales only', () => {
  before(async () => {
    // fresh completed sale: Zawwar item, discount-free, fully paid
    const r = await call('POST', '/api/billing/create', { idempotency_key: key(), amount_paid: 360, items: [
      { partner_inventory_id: ctx.zawwar.inventory_id, location: 'shop', quantity: 2, unit_price: 180 }] });
    assert.equal(r.status, 201, JSON.stringify(r));
  });

  it('dashboard KPIs match the database (cancelled invoice excluded)', async () => {
    const d = (await call('GET', '/api/reports/dashboard?range=today')).data;
    const real = (await query("select sum(total) t from sales where status='completed' and sale_date = public.app_today()")).rows[0].t;
    assert.equal(d.kpis.todaySales, real);
    assert.ok(d.kpis.totalProducts >= 6); assert.ok(d.kpis.totalStockUnits > 0);
    assert.equal(d.kpis.totalExpenses, 100);
    assert.equal(d.charts.daily.length, 1);
    assert.ok(Array.isArray(d.tables.recentInvoices));
    assert.ok(d.charts.byPartner.length >= 1);
  });

  it('daily/monthly/yearly sales reports agree with each other', async () => {
    const day = (await call('GET', '/api/reports/daily_sales?range=this_month')).data;
    const mon = (await call('GET', '/api/reports/monthly_sales?range=this_month')).data;
    const yr = (await call('GET', '/api/reports/yearly_sales?range=this_year')).data;
    const total = day.rows.reduce((a, r) => a + r.revenue, 0);
    assert.ok(total > 0);
    assert.ok(Math.abs(mon.rows.reduce((a, r) => a + r.revenue, 0) - total) < 0.01);
    assert.ok(Math.abs(yr.rows.reduce((a, r) => a + r.revenue, 0) - total) < 0.01);
    assert.equal((await call('GET', '/api/reports/sales?range=this_month')).data.key, 'daily_sales');   // API alias
  });

  it('profit = revenue - cost at time of sale - expenses; collected cash is separate from revenue', async () => {
    const p = (await call('GET', '/api/reports/profit?range=this_month&groupBy=month')).data;
    const t = p.rows.reduce((a, r) => ({ rev: a.rev + r.revenue, cogs: a.cogs + r.cogs, exp: a.exp + r.expenses, net: a.net + r.net_profit }), { rev: 0, cogs: 0, exp: 0, net: 0 });
    // completed sales this period: walk-in Salman x1 (175 @ cost 165), RACE-1 x (3 sales of 3 + 1) and Zawwar x2 (360 @ cost 340)
    const dbRev = (await query("select sum(total) t from sales where status='completed'")).rows[0].t;
    assert.equal(t.rev, dbRev);
    assert.equal(Math.round((t.rev - t.cogs - t.exp) * 100) / 100, Math.round(t.net * 100) / 100);
    assert.equal(t.exp, 100);
    const rev = (await call('GET', '/api/reports/revenue?range=this_month&groupBy=month')).data;
    const collected = rev.rows.reduce((a, r) => a + r.collected, 0);
    const outstanding = rev.rows.reduce((a, r) => a + r.outstanding, 0);
    const realCollected = (await query("select coalesce(sum(p.amount),0) t from payments p join sales s on s.id=p.sale_id where p.voided_at is null and s.status='completed'")).rows[0].t;
    assert.equal(collected, realCollected);
    assert.ok(outstanding > 0 && collected < rev.rows.reduce((a, r) => a + r.revenue, 0), 'unpaid invoices are not counted as cash');
    const ps = (await call('GET', '/api/reports/partner_sales?range=this_month')).data;
    assert.equal(Math.round(ps.rows.reduce((a, r) => a + r.profit, 0) * 100), Math.round((t.rev - t.cogs) * 100));
  });

  it('all 12 reports run; Excel and PDF exports work', async () => {
    const cat = (await call('GET', '/api/reports')).data;
    assert.equal(cat.length, 12);
    for (const r of cat) {
      const res = await call('GET', `/api/reports/${r.key}?range=this_month`);
      assert.equal(res.status, 200, `${r.key}: ${JSON.stringify(res)}`);
      assert.ok(res.data.columns.length > 0, r.key);
    }
    const x = await call('GET', '/api/reports/inventory?format=xlsx', null, { raw: true });
    assert.match(x.headers.get('content-type'), /spreadsheetml/); assert.ok((await x.arrayBuffer()).byteLength > 1000);
    const p = await call('GET', '/api/reports/daily_sales?format=pdf&range=this_month', null, { raw: true });
    assert.match(p.headers.get('content-type'), /pdf/);
    const low = (await call('GET', '/api/reports/low_stock')).data;
    assert.ok(low.rows.every((r) => r.total_qty <= r.min_stock));
  });

  it('partner module: stock and internal profit per partner', async () => {
    const partners = (await call('GET', '/api/partners')).data;
    assert.equal(partners.length, 3);
    const z = partners.find((p) => p.name === 'Zawwar');
    const sum = (await call('GET', `/api/partners/${z.id}/summary?range=this_month`)).data;
    assert.ok(sum.sales.profit > 0); assert.ok(sum.stock.stock_value_cost > 0);
    const inventory = await call('GET', `/api/inventory/partner/${z.id}`);
    assert.ok(inventory.data.every((i) => i.partner_name === 'Zawwar')); assert.ok(inventory.meta.summary.lines >= 1);
    assert.ok((await call('GET', `/api/partners/${z.id}/sales`)).data.length >= 1);
  });
});
