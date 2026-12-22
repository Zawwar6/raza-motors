
import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

const AGG = `left join (
  select customer_id, sum(total) as total, sum(balance) as balance,
         count(*)::int as cnt, max(sale_date) as last_sale
  from sales
  where status = 'completed' and workspace = $1
  group by customer_id
) t on t.customer_id = c.id`;


export const listCustomers = async (f = {}, workspace) => {
  const w = new Where().add('c.is_active').add('c.workspace = ?', workspace);
  if (!f.includeWalkIn) w.add('not c.is_walk_in');
  if (f.q) w.add('(c.name ilike ? or c.phone ilike ?)', contains(f.q), contains(f.q));
  if (f.withBalance) w.add('coalesce(t.balance,0) > 0');

  const { page, limit, offset } = parsePage(f);

  const whereClause = w.clause.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + 1}`);
  const params = [workspace, ...w.params, limit, offset];

  const { rows } = await query(
    `select c.*, coalesce(t.total,0) as total_purchases,
            coalesce(t.balance,0) as outstanding_balance,
            coalesce(t.cnt,0) as invoice_count, t.last_sale,
            count(*) over() as _total
     from customers c ${AGG} ${whereClause}
     order by c.is_walk_in desc, c.name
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


export const getCustomer = async (id, workspace) => {
  const c = await query(
    `select c.*, coalesce(t.total,0) as total_purchases,
            coalesce(t.balance,0) as outstanding_balance,
            coalesce(t.cnt,0) as invoice_count
     from customers c ${AGG}
     where c.id = $2 and c.workspace = $1`,
    [workspace, id]);

  if (!c.rows[0]) throw ApiError.notFound('Customer not found');

  const [invoices, items] = await Promise.all([
    query(
      `select id, invoice_no, sale_date, total, amount_paid, balance, payment_status, status
       from sales where customer_id = $1 and workspace = $2
       order by sale_date desc, created_at desc limit 100`,
      [id, workspace]),
    query(
      `select s.invoice_no, s.sale_date, si.item_code, si.description, si.brand,
              si.quantity, si.unit_price, si.line_total
       from sale_items si join sales s on s.id = si.sale_id
       where s.customer_id = $1 and s.workspace = $2 and s.status = 'completed'
       order by s.sale_date desc, s.created_at desc limit 200`,
      [id, workspace]),
  ]);

  return { ...c.rows[0], invoices: invoices.rows, purchases: items.rows };
};

export const createCustomer = async (d, workspace) => {
  return (await query(
    `insert into customers(name, phone, email, address, notes, workspace)
     values ($1,$2,$3,$4,$5,$6) returning *`,
    [d.name, d.phone ?? null, d.email ?? null, d.address ?? null, d.notes ?? null, workspace]
  )).rows[0];
};

export const updateCustomer = async (id, d, workspace) => {
  const cur = (await query(
    'select * from customers where id = $1 and workspace = $2',
    [id, workspace]
  )).rows[0];

  if (!cur) throw ApiError.notFound('Customer not found');
  if (cur.is_walk_in) throw ApiError.badRequest('The walk-in customer cannot be edited');

  const m = { ...cur, ...d };

  return (await query(
    `update customers
     set name=$3, phone=$4, email=$5, address=$6, notes=$7, is_active=$8
     where id=$1 and workspace=$2 returning *`,
    [id, workspace, m.name, m.phone, m.email, m.address, m.notes, m.is_active]
  )).rows[0];
};
