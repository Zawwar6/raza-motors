import { query, withTransaction } from '../../config/database.js';
import { Where, contains, startsWith, normalizeCode, buildSet, pick, audit } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';

const SORTS = {
  item_code: 'item_code', partner: 'partner_name', brand: 'brand', qty: 'total_qty', rate: 'rate', updated: 'updated_at',
};
const NORM = (col) => `regexp_replace(lower(coalesce(${col},'')),'[^a-z0-9]','','g')`;

/**
 * Smart search + filtered listing over v_inventory (one row per partner/brand/type variation).
 * Search matches ITEM CODE, GEN TYPE AND NUMBER and PART2 (partial, case-insensitive; dashes and
 * spaces are ignored, so "8032732478" finds "80327-32478"). Every matching variation is returned.
 */
export const searchInventory = async (f = {}) => {
  const w = new Where();
  if (!f.includeInactive) w.add('is_active');
  const rank = [];
  const rankParams = [];
  if (f.q) {
    const raw = f.q.trim();
    const norm = normalizeCode(raw);
    const conds = ['item_code ilike ?', 'gen_number ilike ?', 'part2 ilike ?'];
    const vals = [contains(raw), contains(raw), contains(raw)];
    if (norm.length >= 3) {
      conds.push(`${NORM('gen_number')} like ?`, `${NORM('part2')} like ?`);
      vals.push(`%${norm}%`, `%${norm}%`);
    }
    if (f.includeDescription) { conds.push('description ilike ?'); vals.push(contains(raw)); }
    w.add(`(${conds.join(' or ')})`, ...vals);
    rank.push('(lower(item_code) = lower(?))', `(${NORM('gen_number')} = ?)`, `(${NORM('part2')} = ?)`);
    rankParams.push(raw, norm, norm);
  }
  if (f.partnerId) w.add('partner_id = ?', f.partnerId);
  if (f.brand) w.add('lower(brand) = lower(?)', f.brand);
  if (f.type) w.add('lower(type) = lower(?)', f.type);
  if (f.vendorId) w.add('vendor_id = ?', f.vendorId);
  if (f.location) w.add('(shop_location ilike ? or godown_location ilike ?)', contains(f.location), contains(f.location));
  if (f.lowStock) w.add('total_qty <= min_stock');
  if (f.inStock) w.add('total_qty > 0');

  const { page, limit, offset } = parsePage(f);
  const dir = f.dir === 'desc' ? 'desc' : 'asc';
  // relevance ranking only applies when the user has not picked a sort column
  let orderBy;
  const params = [...w.params];
  if (f.sort) orderBy = `${SORTS[f.sort]} ${dir}, item_code, partner_name`;
  else if (rank.length) {
    const rk = rank.map((r) => r.replace(/\?/g, () => { params.push(rankParams.shift()); return `$${params.length}`; }));
    orderBy = `${rk.join(' desc, ')} desc, item_code, brand nulls last, partner_name`;
  } else orderBy = 'item_code, brand nulls last, partner_name';

  params.push(limit, offset);
  const { rows } = await query(
    `select *, count(*) over() as _total from v_inventory ${w.clause}
     order by ${orderBy} limit $${params.length - 1} offset $${params.length}`, params);
  const total = rows[0]?._total ?? 0;
  return { items: rows.map(({ _total, ...r }) => r), total, page, limit };
};

/** Auto-complete suggestions across the three searchable fields. */
export const suggest = async (q) => {
  const term = (q || '').trim();
  if (term.length < 1) return [];
  const { rows } = await query(
    `select value, field from (
       select item_code as value, 'item_code' as field, 0 as pri from products where item_code ilike $1
       union select gen_number, 'gen_number', 0 from products where gen_number ilike $1
       union select part2, 'part2', 0 from partner_inventory where part2 ilike $1
       union select item_code, 'item_code', 1 from products where item_code ilike $2
       union select gen_number, 'gen_number', 1 from products where gen_number ilike $2
       union select part2, 'part2', 1 from partner_inventory where part2 ilike $2
     ) s where value is not null order by pri, value limit 8`,
    [startsWith(term), contains(term)]);
  const seen = new Set();
  return rows.filter((r) => { const k = `${r.field}:${r.value}`; if (seen.has(k)) return false; seen.add(k); return true; });
};

export const filterOptions = async () => {
  const [brands, types, partners, locations] = await Promise.all([
    query("select distinct brand as v from products where brand is not null and brand <> '' order by 1"),
    query("select distinct type as v from products where type is not null and type <> '' order by 1"),
    query('select id, name from partners where is_active order by name'),
    query(`select distinct l as v from (select shop_location l from partner_inventory union all select location from godown_inventory) x
           where l is not null and l <> '' order by 1`),
  ]);
  return { brands: brands.rows.map((r) => r.v), types: types.rows.map((r) => r.v),
           partners: partners.rows, locations: locations.rows.map((r) => r.v) };
};

export const getLine = async (id) => {
  const { rows } = await query('select * from v_inventory where inventory_id = $1', [id]);
  if (!rows[0]) throw ApiError.notFound('Inventory record not found');
  const [godowns, movements] = await Promise.all([
    query(`select gi.godown_id, g.name as godown_name, gi.quantity, gi.location from godown_inventory gi
           join godowns g on g.id = gi.godown_id where gi.partner_inventory_id = $1 order by g.name`, [id]),
    listMovements({ inventoryId: id, limit: 15 }),
  ]);
  return { ...rows[0], godowns: godowns.rows, recent_movements: movements.items };
};

export const summary = async (partnerId) => {
  const params = partnerId ? [partnerId] : [];
  const { rows } = await query(
    `select count(*)::int as lines, coalesce(sum(shop_qty),0)::int as shop_qty, coalesce(sum(godown_qty),0)::int as godown_qty,
            coalesce(sum(total_qty),0)::int as total_qty, coalesce(sum(stock_value_cost),0) as stock_value_cost,
            coalesce(sum(stock_value_rate),0) as stock_value_rate,
            count(*) filter (where total_qty <= min_stock)::int as low_stock
     from v_inventory where is_active ${partnerId ? 'and partner_id = $1' : ''}`, params);
  return rows[0];
};

/** Find a product by its identity (item code + brand + type + genuine number) or create it. */
export const findOrCreateProduct = async (client, p) => {
  const found = await client.query(
    `select * from products where lower(btrim(item_code)) = lower(btrim($1))
       and lower(btrim(coalesce(brand,''))) = lower(btrim($2)) and lower(btrim(coalesce(type,''))) = lower(btrim($3))
       and lower(btrim(coalesce(gen_number,''))) = lower(btrim($4))`,
    [p.item_code, p.brand || '', p.type || '', p.gen_number || '']);
  if (found.rows[0]) return { product: found.rows[0], created: false };
  const ins = await client.query(
    `insert into products(item_code, description, brand, gen_number, type, size_id, size_od, size_wt, size_th)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [p.item_code, p.description ?? null, p.brand ?? null, p.gen_number ?? null, p.type ?? null,
     p.size_id ?? null, p.size_od ?? null, p.size_wt ?? null, p.size_th ?? null]);
  return { product: ins.rows[0], created: true };
};

/** Set (or create) the location label of a godown bucket without touching quantity. */
export const setGodownLocation = (client, inventoryId, godownId, location) =>
  client.query(
    `insert into godown_inventory(partner_inventory_id, godown_id, quantity, location) values ($1,$2,0,$3)
     on conflict (partner_inventory_id, godown_id) do update set location = excluded.location`,
    [inventoryId, godownId, location]);

export const defaultGodownId = async (client) =>
  (await client.query('select id from godowns where is_active order by created_at limit 1')).rows[0]?.id;

/** Create a partner stock line for an existing product, with optional opening stock (recorded as movements). */
export const createLine = async (client, data, userId, mv = { type: 'stock_in', note: 'Opening stock' }) => {
  const ins = await client.query(
    `insert into partner_inventory(product_id, partner_id, part2, rate, cost, shop_location, vendor_id, min_stock)
     values ($1,$2,$3,$4,$5,$6,$7,coalesce($8,10)) returning id`,
    [data.product_id, data.partner_id, data.part2 ?? null, data.rate ?? 0, data.cost ?? 0,
     data.shop_location ?? null, data.vendor_id ?? null, data.min_stock ?? null]);
  const id = ins.rows[0].id;
  if (data.shop_qty > 0) {
    await client.query('select adjust_stock($1)', [JSON.stringify({ partner_inventory_id: id, location: 'shop',
      delta: data.shop_qty, movement_type: mv.type, vendor_id: data.vendor_id, note: mv.note, user_id: userId })]);
  }
  if (data.godown_qty > 0 || data.godown_location) {
    const gid = data.godown_id || await defaultGodownId(client);
    if (data.godown_location) await setGodownLocation(client, id, gid, data.godown_location);
    if (data.godown_qty > 0) {
      await client.query('select adjust_stock($1)', [JSON.stringify({ partner_inventory_id: id, location: 'godown',
        godown_id: gid, delta: data.godown_qty, movement_type: mv.type, vendor_id: data.vendor_id, note: mv.note, user_id: userId })]);
    }
  }
  await audit(client, userId, 'inventory.create', 'partner_inventory', id, { product_id: data.product_id, partner_id: data.partner_id });
  return id;
};

export const addLine = (data, user) => withTransaction(async (client) => {
  const dup = await client.query('select 1 from partner_inventory where product_id = $1 and partner_id = $2', [data.product_id, data.partner_id]);
  if (dup.rows[0]) throw ApiError.conflict('This partner already has a stock record for this product');
  const id = await createLine(client, data, user.id);
  return { id };
});

export const updateLine = (id, data, user) => withTransaction(async (client) => {
  const fields = pick(data, ['part2', 'rate', 'cost', 'shop_location', 'vendor_id', 'min_stock', 'is_active']);
  if (Object.keys(fields).length) {
    const { sql, params } = buildSet(fields, 2);
    const r = await client.query(`update partner_inventory set ${sql} where id = $1`, [id, ...params]);
    if (!r.rowCount) throw ApiError.notFound('Inventory record not found');
  } else {
    const r = await client.query('select 1 from partner_inventory where id = $1', [id]);
    if (!r.rowCount) throw ApiError.notFound('Inventory record not found');
  }
  for (const g of data.godown_locations || []) await setGodownLocation(client, id, g.godown_id, g.location);
  await audit(client, user.id, 'inventory.update', 'partner_inventory', id, fields);
  return { id };
});

/** Delete only when there is no stock and no history; otherwise archive (soft delete). */
export const deleteLine = (id, user) => withTransaction(async (client) => {
  const { rows } = await client.query('select * from v_inventory where inventory_id = $1', [id]);
  if (!rows[0]) throw ApiError.notFound('Inventory record not found');
  if (rows[0].total_qty > 0) throw ApiError.conflict(`Cannot remove: ${rows[0].total_qty} units are still in stock. Sell or adjust the stock to zero first.`);
  const refs = await client.query(
    `select (select count(*) from sale_items where partner_inventory_id = $1)::int as sales,
            (select count(*) from stock_movements where partner_inventory_id = $1)::int as moves`, [id]);
  if (refs.rows[0].sales > 0 || refs.rows[0].moves > 0) {
    await client.query('update partner_inventory set is_active = false where id = $1', [id]);
    await audit(client, user.id, 'inventory.archive', 'partner_inventory', id);
    return { archived: true, message: 'This record has sales or stock history, so it was archived instead of deleted.' };
  }
  await client.query('delete from godown_inventory where partner_inventory_id = $1', [id]);
  await client.query('delete from partner_inventory where id = $1', [id]);
  await audit(client, user.id, 'inventory.delete', 'partner_inventory', id);
  return { deleted: true };
});

export const adjust = (data, user) => withTransaction(async (client) => {
  // stock_out is stored as a negative change; adjustment keeps the sign the operator entered
  const delta = data.movement_type === 'stock_in' ? Math.abs(data.quantity)
    : data.movement_type === 'stock_out' ? -Math.abs(data.quantity) : data.quantity;
  const r = await client.query('select adjust_stock($1) as r', [JSON.stringify({
    partner_inventory_id: data.partner_inventory_id, location: data.location, godown_id: data.godown_id,
    delta, movement_type: data.movement_type, vendor_id: data.vendor_id, cost: data.cost, note: data.note, user_id: user.id })]);
  return r.rows[0].r;
});

export const listMovements = async (f = {}) => {
  const w = new Where();
  if (f.inventoryId) w.add('m.partner_inventory_id = ?', f.inventoryId);
  if (f.partnerId) w.add('m.partner_id = ?', f.partnerId);
  if (f.productId) w.add('m.product_id = ?', f.productId);
  if (f.location) w.add('m.location_type = ?', f.location);
  if (f.type) w.add('m.movement_type = ?', f.type);
  if (f.from) w.add("(m.created_at at time zone 'Asia/Karachi')::date >= ?", f.from);
  if (f.to) w.add("(m.created_at at time zone 'Asia/Karachi')::date <= ?", f.to);
  if (f.q) w.add('(pr.item_code ilike ? or pr.gen_number ilike ?)', contains(f.q), contains(f.q));
  const { page, limit, offset } = parsePage(f, { defaultLimit: 25 });
  const params = [...w.params, limit, offset];
  const { rows } = await query(
    `select m.id, m.created_at, m.movement_type, m.location_type, m.quantity, m.balance_after, m.note,
            m.reference_type, m.reference_id, pr.item_code, pr.description, pr.brand, pr.type, pa.name as partner_name,
            g.name as godown_name, v.name as vendor_name, s.invoice_no, count(*) over() as _total
     from stock_movements m
     join products pr on pr.id = m.product_id join partners pa on pa.id = m.partner_id
     left join godowns g on g.id = m.godown_id left join vendors v on v.id = m.vendor_id
     left join sales s on m.reference_type = 'sale' and s.id = m.reference_id
     ${w.clause} order by m.id desc limit $${params.length - 1} offset $${params.length}`, params);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};
