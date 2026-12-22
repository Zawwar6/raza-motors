
import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listPartners = async (workspace) => (await query(
  `SELECT
     p.id,
     p.name,
     p.is_active,
     COALESCE(i.lines, 0)::int AS stock_lines,
     COALESCE(i.shop_qty, 0)::int AS shop_qty,
     COALESCE(i.godown_qty, 0)::int AS godown_qty,
     COALESCE(i.total_qty, 0)::int AS total_qty,
     COALESCE(i.value_cost, 0) AS stock_value_cost,
     COALESCE(i.value_rate, 0) AS stock_value_rate,
     COALESCE(i.low, 0)::int AS low_stock
   FROM partners p
   LEFT JOIN (
     SELECT
       partner_id,
       COUNT(*) AS lines,
       SUM(shop_qty) AS shop_qty,
       SUM(godown_qty) AS godown_qty,
       SUM(total_qty) AS total_qty,
       SUM(stock_value_cost) AS value_cost,
       SUM(stock_value_rate) AS value_rate,
       COUNT(*) FILTER (WHERE total_qty <= min_stock) AS low
     FROM v_inventory
     WHERE is_active AND workspace = $1
     GROUP BY partner_id
   ) i ON i.partner_id = p.id
   WHERE p.workspace = $1
   ORDER BY p.name`,
  [workspace]
)).rows;

export const createPartner = async ({ name }, workspace) => {
  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const r = await query(
    `INSERT INTO partners (name, workspace)
     VALUES ($1, $2)
     RETURNING *`,
    [name, workspace]
  );

  return r.rows[0];
};

export const updatePartner = async (id, data, workspace) => {
  const r = await query(
    `UPDATE partners
     SET name = COALESCE($3, name),
         is_active = COALESCE($4, is_active)
     WHERE id = $1 AND workspace = $2
     RETURNING *`,
    [id, workspace, data.name ?? null, data.is_active ?? null]
  );

  if (!r.rows[0]) {
    throw ApiError.notFound('Partner not found');
  }

  return r.rows[0];
};

/**
 * Internal partner profit:
 * Revenue (net of allocated invoice discount) minus cost at time of sale.
 */
export const partnerSummary = async (id, { from, to } = {}, workspace) => {
  const p = await query(
    `SELECT *
     FROM partners
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  );

  if (!p.rows[0]) {
    throw ApiError.notFound('Partner not found');
  }

  const w = new Where()
    .add('si.partner_id = ?', id)
    .add('si.workspace = ?', workspace)
    .add('s.workspace = ?', workspace)
    .add("s.status = 'completed'");

  if (from) w.add('s.sale_date >= ?', from);
  if (to) w.add('s.sale_date <= ?', to);

  const sales = await query(
    `SELECT
       COALESCE(SUM(si.quantity), 0)::int AS units,
       COALESCE(SUM(si.net_amount), 0) AS revenue,
       COALESCE(SUM(si.quantity * si.unit_cost), 0) AS cogs,
       COALESCE(SUM(si.net_amount - si.quantity * si.unit_cost), 0) AS profit,
       COUNT(DISTINCT s.id)::int AS invoices
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     ${w.clause}`,
    w.params
  );

  const stock = (await listPartners(workspace))
    .find((x) => x.id === id);

  return {
    partner: p.rows[0],
    stock,
    sales: sales.rows[0]
  };
};

export const partnerSales = async (id, f = {}, workspace) => {
  const w = new Where()
    .add('si.partner_id = ?', id)
    .add('si.workspace = ?', workspace)
    .add('s.workspace = ?', workspace)
    .add('c.workspace = ?', workspace);

  if (f.from) w.add('s.sale_date >= ?', f.from);
  if (f.to) w.add('s.sale_date <= ?', f.to);

  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `SELECT
       s.id AS sale_id,
       s.invoice_no,
       s.sale_date,
       s.status,
       c.name AS customer_name,
       si.item_code,
       si.description,
       si.brand,
       si.stock_location,
       si.quantity,
       si.unit_price,
       si.unit_cost,
       si.net_amount,
       (si.net_amount - si.quantity * si.unit_cost) AS profit,
       COUNT(*) OVER() AS _total
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     JOIN customers c ON c.id = s.customer_id
     ${w.clause}
     ORDER BY s.sale_date DESC, s.created_at DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit
  };
};
