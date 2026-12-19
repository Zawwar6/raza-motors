import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listPartners = async () => (await query(
  `select p.id, p.name, p.is_active,
     coalesce(i.lines,0)::int as stock_lines, coalesce(i.shop_qty,0)::int as shop_qty, coalesce(i.godown_qty,0)::int as godown_qty,
     coalesce(i.total_qty,0)::int as total_qty, coalesce(i.value_cost,0) as stock_value_cost,
     coalesce(i.value_rate,0) as stock_value_rate, coalesce(i.low,0)::int as low_stock
   from partners p left join (
     select partner_id, count(*) lines, sum(shop_qty) shop_qty, sum(godown_qty) godown_qty, sum(total_qty) total_qty,
            sum(stock_value_cost) value_cost, sum(stock_value_rate) value_rate, count(*) filter (where total_qty <= min_stock) low
     from v_inventory where is_active group by partner_id) i on i.partner_id = p.id
   order by p.name`)).rows;

export const createPartner = async ({ name }) => {
  const r = await query('insert into partners(name) values ($1) returning *', [name]);
  return r.rows[0];
};

export const updatePartner = async (id, data) => {
  const r = await query('update partners set name = coalesce($2, name), is_active = coalesce($3, is_active) where id = $1 returning *',
    [id, data.name ?? null, data.is_active ?? null]);
  if (!r.rows[0]) throw ApiError.notFound('Partner not found');
  return r.rows[0];
};

/** Internal partner profit: revenue (net of allocated invoice discount) minus cost at time of sale. */
export const partnerSummary = async (id, { from, to } = {}) => {
  const p = await query('select * from partners where id = $1', [id]);
  if (!p.rows[0]) throw ApiError.notFound('Partner not found');
  const w = new Where().add('si.partner_id = ?', id).add("s.status = 'completed'");
  if (from) w.add('s.sale_date >= ?', from);
  if (to) w.add('s.sale_date <= ?', to);
  const sales = await query(
    `select coalesce(sum(si.quantity),0)::int as units, coalesce(sum(si.net_amount),0) as revenue,
            coalesce(sum(si.quantity * si.unit_cost),0) as cogs,
            coalesce(sum(si.net_amount - si.quantity * si.unit_cost),0) as profit, count(distinct s.id)::int as invoices
     from sale_items si join sales s on s.id = si.sale_id ${w.clause}`, w.params);
  const stock = (await listPartners()).find((x) => x.id === id);
  return { partner: p.rows[0], stock, sales: sales.rows[0] };
};

export const partnerSales = async (id, f = {}) => {
  const w = new Where().add('si.partner_id = ?', id);
  if (f.from) w.add('s.sale_date >= ?', f.from);
  if (f.to) w.add('s.sale_date <= ?', f.to);
  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];
  const { rows } = await query(
    `select s.id as sale_id, s.invoice_no, s.sale_date, s.status, c.name as customer_name, si.item_code, si.description, si.brand,
            si.stock_location, si.quantity, si.unit_price, si.unit_cost, si.net_amount,
            (si.net_amount - si.quantity * si.unit_cost) as profit, count(*) over() as _total
     from sale_items si join sales s on s.id = si.sale_id join customers c on c.id = s.customer_id
     ${w.clause} order by s.sale_date desc, s.created_at desc limit $${params.length - 1} offset $${params.length}`, params);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};
