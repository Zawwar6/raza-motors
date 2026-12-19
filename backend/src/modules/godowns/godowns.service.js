import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listGodowns = async () => (await query(
  `select g.*, coalesce(sum(gi.quantity),0)::int as total_qty, count(gi.id) filter (where gi.quantity > 0)::int as stock_lines
   from godowns g left join godown_inventory gi on gi.godown_id = g.id group by g.id order by g.name`)).rows;

export const createGodown = async (d) => (await query('insert into godowns(name, address) values ($1,$2) returning *', [d.name, d.address ?? null])).rows[0];
export const updateGodown = async (id, d) => {
  const r = await query('update godowns set name = coalesce($2,name), address = coalesce($3,address), is_active = coalesce($4,is_active) where id = $1 returning *',
    [id, d.name ?? null, d.address ?? null, d.is_active ?? null]);
  if (!r.rows[0]) throw ApiError.notFound('Godown not found');
  return r.rows[0];
};

/** Godown stock by partner/product/location (quantity is the GODOWN bucket only). */
export const godownInventory = async (f = {}) => {
  const w = new Where();
  if (f.partnerId) w.add('v.partner_id = ?', f.partnerId);
  if (f.godownId) w.add('gi.godown_id = ?', f.godownId);
  if (f.location) w.add('gi.location ilike ?', contains(f.location));
  if (f.inStock) w.add('gi.quantity > 0');
  if (f.q) w.add('(v.item_code ilike ? or v.gen_number ilike ? or v.part2 ilike ?)', contains(f.q), contains(f.q), contains(f.q));
  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];
  const { rows } = await query(
    `select gi.id, gi.godown_id, g.name as godown_name, gi.location as godown_location, gi.quantity as godown_qty,
            v.inventory_id, v.partner_id, v.partner_name, v.item_code, v.description, v.brand, v.type, v.gen_number, v.part2,
            v.shop_qty, v.shop_location, v.cost, v.rate, (gi.quantity * v.cost)::numeric(16,2) as stock_value_cost,
            count(*) over() as _total
     from godown_inventory gi join v_inventory v on v.inventory_id = gi.partner_inventory_id
     join godowns g on g.id = gi.godown_id ${w.clause}
     order by v.item_code, v.partner_name limit $${params.length - 1} offset $${params.length}`, params);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};

export const transfer = (d, user) => withTransaction(async (client) => {
  const r = await client.query('select transfer_stock($1) as r', [JSON.stringify({ ...d, user_id: user.id })]);
  return r.rows[0].r;
});
