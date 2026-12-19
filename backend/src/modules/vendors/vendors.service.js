import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listVendors = async (f = {}) => {
  const w = new Where().add('v.is_active');
  if (f.q) w.add('(v.name ilike ? or v.contact_person ilike ? or v.phone ilike ?)', contains(f.q), contains(f.q), contains(f.q));
  const { page, limit, offset } = parsePage(f, { defaultLimit: 50 });
  const params = [...w.params, limit, offset];
  const { rows } = await query(
    `select v.*, (select count(*)::int from partner_inventory pi where pi.vendor_id = v.id and pi.is_active) as product_count,
            (select coalesce(sum(m.quantity),0)::int from stock_movements m where m.vendor_id = v.id and m.movement_type = 'stock_in') as units_supplied,
            count(*) over() as _total
     from vendors v ${w.clause} order by v.name limit $${params.length - 1} offset $${params.length}`, params);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};

export const getVendor = async (id) => {
  const v = await query('select * from vendors where id = $1', [id]);
  if (!v.rows[0]) throw ApiError.notFound('Vendor not found');
  const [products, purchases] = await Promise.all([
    query('select * from v_inventory where vendor_id = $1 and is_active order by item_code, partner_name', [id]),
    query(`select m.created_at, m.quantity, m.location_type, m.movement_type, m.note, pr.item_code, pr.description, pr.brand, pa.name as partner_name,
                  pi.cost as current_cost
           from stock_movements m join products pr on pr.id = m.product_id join partners pa on pa.id = m.partner_id
           join partner_inventory pi on pi.id = m.partner_inventory_id
           where m.vendor_id = $1 and m.movement_type in ('stock_in','import') order by m.id desc limit 200`, [id]),
  ]);
  return { ...v.rows[0], products: products.rows, purchases: purchases.rows };
};

export const createVendor = async (d) => (await query(
  'insert into vendors(name, contact_person, phone, email, address, notes) values ($1,$2,$3,$4,$5,$6) returning *',
  [d.name, d.contact_person ?? null, d.phone ?? null, d.email ?? null, d.address ?? null, d.notes ?? null])).rows[0];

export const updateVendor = async (id, d) => {
  const cur = (await query('select * from vendors where id = $1', [id])).rows[0];
  if (!cur) throw ApiError.notFound('Vendor not found');
  const m = { ...cur, ...d };
  return (await query(
    'update vendors set name=$2, contact_person=$3, phone=$4, email=$5, address=$6, notes=$7, is_active=$8 where id=$1 returning *',
    [id, m.name, m.contact_person, m.phone, m.email, m.address, m.notes, m.is_active])).rows[0];
};

/** A vendor linked to stock lines or stock history is archived rather than deleted. */
export const deleteVendor = async (id) => {
  const refs = (await query(
    `select (select count(*) from partner_inventory where vendor_id = $1)::int as lines,
            (select count(*) from stock_movements where vendor_id = $1)::int as moves`, [id])).rows[0];
  if (refs.lines > 0 || refs.moves > 0) {
    const r = await query('update vendors set is_active = false where id = $1 returning id', [id]);
    if (!r.rowCount) throw ApiError.notFound('Vendor not found');
    return { archived: true, message: 'This vendor is linked to products or stock history, so it was archived instead of deleted.' };
  }
  const r = await query('delete from vendors where id = $1', [id]);
  if (!r.rowCount) throw ApiError.notFound('Vendor not found');
  return { deleted: true };
};
