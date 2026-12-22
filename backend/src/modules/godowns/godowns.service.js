import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listGodowns = async (workspace) => (await query(
  `select g.*, coalesce(sum(gi.quantity),0)::int as total_qty,
          count(gi.id) filter (where gi.quantity > 0)::int as stock_lines
   from godowns g
   left join godown_inventory gi
     on gi.godown_id = g.id
     and gi.workspace = $1
   where g.workspace = $1
   group by g.id
   order by g.name`,
  [workspace]
)).rows;

export const createGodown = async (d, workspace) => (
  await query(
    `INSERT INTO godowns (name, address, workspace)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [d.name, d.address ?? null, workspace]
  )
).rows[0];

export const updateGodown = async (id, d, workspace) => {
  const r = await query(
    `UPDATE godowns
     SET name = COALESCE($3, name),
         address = COALESCE($4, address),
         is_active = COALESCE($5, is_active)
     WHERE id = $1 AND workspace = $2
     RETURNING *`,
    [id, workspace, d.name ?? null, d.address ?? null, d.is_active ?? null]
  );

  if (!r.rows[0]) throw ApiError.notFound('Godown not found');
  return r.rows[0];
};

/** Godown stock by partner/product/location (quantity is the GODOWN bucket only). */
export const godownInventory = async (f = {}, workspace) => {
  const w = new Where();
  w.add('gi.workspace = ?', workspace);
  w.add('v.workspace = ?', workspace);
  w.add('g.workspace = ?', workspace);

  if (f.partnerId) w.add('v.partner_id = ?', f.partnerId);
  if (f.godownId) w.add('gi.godown_id = ?', f.godownId);
  if (f.location) w.add('gi.location ilike ?', contains(f.location));
  if (f.inStock) w.add('gi.quantity > 0');
  if (f.q) w.add(
    '(v.item_code ilike ? or v.gen_number ilike ? or v.part2 ilike ?)',
    contains(f.q), contains(f.q), contains(f.q)
  );

  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `select gi.id, gi.godown_id, g.name as godown_name,
            gi.location as godown_location, gi.quantity as godown_qty,
            v.inventory_id, v.partner_id, v.partner_name, v.item_code,
            v.description, v.brand, v.type, v.gen_number, v.part2,
            v.shop_qty, v.shop_location, v.cost, v.rate,
            (gi.quantity * v.cost)::numeric(16,2) as stock_value_cost,
            count(*) over() as _total
     from godown_inventory gi
     join v_inventory v on v.inventory_id = gi.partner_inventory_id
     join godowns g on g.id = gi.godown_id
     ${w.clause}
     order by v.item_code, v.partner_name
     limit $${params.length - 1} offset $${params.length}`,
    params
  );

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit
  };
};

export const transfer = async (d, user) => {
  throw ApiError.badRequest(
    'Stock transfer between Shop and Godown workspaces is not allowed.'
  );
};
