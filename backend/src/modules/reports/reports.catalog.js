/**
 * Report definitions. FINANCIAL RULES (documented in docs/BUSINESS_LOGIC.md):
 *  - Net sales revenue  = sum of invoice totals after discounts, completed (non-cancelled) invoices only.
 *  - COGS               = quantity * unit_cost saved on the invoice line at the time of sale.
 *  - Gross profit       = net sales revenue - COGS.
 *  - Net profit         = gross profit - recorded expenses in the same period.
 *  - Collected cash     = non-voided payments, by payment date (separate from revenue).
 *  - Receivables        = outstanding balance on completed invoices (unpaid invoices are NOT cash).
 */
import { query } from '../../config/database.js';
import { Where, contains } from '../../utils/sql.js';
import { resolveRange } from '../../utils/dates.js';

const PERIOD = {
  day: (c) => `to_char(${c}, 'YYYY-MM-DD')`,
  month: (c) => `to_char(${c}, 'YYYY-MM')`,
  year: (c) => `to_char(${c}, 'YYYY')`,
};
const KPAD = "(created_at at time zone 'Asia/Karachi')::date";
const col = (key, label, type = 'text') => ({ key, label, type });
const sum = (rows, k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
const r2 = (n) => Math.round(n * 100) / 100;
const S = (label, value, type = 'money') => ({ label, value: type === 'money' ? r2(value) : value, type });
const margin = (rev, profit) => (rev ? r2((profit / rev) * 100) : 0);

/** Item-level sales aggregation (supports partner filter because revenue is allocated per item). */
const salesBase = (f, extra = []) => {
  const w = new Where()
    .add("s.status = 'completed'")
    .add('s.sale_date between ? and ?', f.from, f.to)
    .add('s.workspace = ?', f.workspace)
    .add('si.workspace = ?', f.workspace);

  if (f.partnerId) {
    w.add('si.partner_id = ?', f.partnerId);
  }

  extra.forEach(([sql, ...v]) => w.add(sql, ...v));

  return w;
};

const salesByPeriod = (title) => async (f) => {
  const g = f.groupBy || 'day';
  const w = salesBase(f);
  const { rows } = await query(
    `select ${PERIOD[g]('s.sale_date')} as period, count(distinct s.id)::int as invoices, sum(si.quantity)::int as units,
            sum(si.quantity * si.unit_price) as gross, sum(si.discount + si.allocated_discount) as discount,
            sum(si.net_amount) as revenue, sum(si.quantity * si.unit_cost) as cogs,
            sum(si.net_amount - si.quantity * si.unit_cost) as profit
     from sale_items si join sales s on s.id = si.sale_id ${w.clause} group by 1 order by 1`, w.params);
  return {
    title, columns: [col('period', g === 'day' ? 'Date' : g === 'month' ? 'Month' : 'Year'), col('invoices', 'Invoices', 'number'), col('units', 'Units', 'number'),
      col('gross', 'Gross sales', 'money'), col('discount', 'Discounts', 'money'), col('revenue', 'Net revenue', 'money'),
      col('cogs', 'Cost of goods', 'money'), col('profit', 'Gross profit', 'money')],
    rows,
    summary: [S('Invoices', sum(rows, 'invoices'), 'number'), S('Net revenue', sum(rows, 'revenue')), S('Cost of goods', sum(rows, 'cogs')), S('Gross profit', sum(rows, 'profit'))],
  };
};

const partnerSales = async (f) => {
  const w = salesBase(f);
  const { rows } = await query(
    `select pa.name as partner, count(distinct s.id)::int as invoices, sum(si.quantity)::int as units,
            sum(si.net_amount) as revenue, sum(si.quantity * si.unit_cost) as cogs, sum(si.net_amount - si.quantity * si.unit_cost) as profit
     from sale_items si join sales s on s.id = si.sale_id join partners pa on pa.id = si.partner_id ${w.clause} group by pa.name order by revenue desc`, w.params);
  rows.forEach((r) => { r.margin = margin(r.revenue, r.profit); });
  return {
    title: 'Partner-wise sales and profit (internal)',
    columns: [col('partner', 'Partner'), col('invoices', 'Invoices', 'number'), col('units', 'Units', 'number'), col('revenue', 'Net revenue', 'money'),
      col('cogs', 'Cost of goods', 'money'), col('profit', 'Profit', 'money'), col('margin', 'Margin %', 'number')],
    rows, summary: [S('Net revenue', sum(rows, 'revenue')), S('Profit', sum(rows, 'profit'))],
  };
};

const productSales = async (f) => {
  const extra = f.q ? [['(si.item_code ilike ? or si.gen_number ilike ? or si.description ilike ?)', contains(f.q), contains(f.q), contains(f.q)]] : [];
  const w = salesBase(f, extra);
  const { rows } = await query(
    `select si.item_code, si.description, si.brand, si.type, sum(si.quantity)::int as units, sum(si.net_amount) as revenue,
            sum(si.quantity * si.unit_cost) as cogs, sum(si.net_amount - si.quantity * si.unit_cost) as profit
     from sale_items si join sales s on s.id = si.sale_id ${w.clause}
     group by si.item_code, si.description, si.brand, si.type order by revenue desc limit 5000`, w.params);
  return {
    title: 'Product-wise sales',
    columns: [col('item_code', 'Item code'), col('description', 'Description'), col('brand', 'Brand'), col('type', 'Type'), col('units', 'Units', 'number'),
      col('revenue', 'Net revenue', 'money'), col('cogs', 'Cost of goods', 'money'), col('profit', 'Profit', 'money')],
    rows, summary: [S('Units sold', sum(rows, 'units'), 'number'), S('Net revenue', sum(rows, 'revenue')), S('Profit', sum(rows, 'profit'))],
  };
};

const invFilter = (f, extra) => {
  const w = new Where()
    .add('is_active')
    .add('workspace = ?', f.workspace);

  if (f.partnerId) {
    w.add('partner_id = ?', f.partnerId);
  }

  if (f.q) {
    w.add(
      '(item_code ilike ? or gen_number ilike ? or part2 ilike ? or description ilike ?)',
      contains(f.q),
      contains(f.q),
      contains(f.q),
      contains(f.q)
    );
  }

  if (extra) {
    w.add(extra);
  }

  return w;
};
const invCols = [col('partner_name', 'Partner'), col('item_code', 'Item code'), col('description', 'Description'), col('brand', 'Brand'), col('type', 'Type'),
  col('shop_qty', 'Shop qty', 'number'), col('godown_qty', 'Godown qty', 'number'), col('total_qty', 'Total', 'number'),
  col('cost', 'Cost', 'money'), col('rate', 'Rate', 'money'), col('stock_value_cost', 'Value at cost', 'money')];

const inventory = async (f) => {
  const w = invFilter(f);
  const { rows } = await query(`select * from v_inventory ${w.clause} order by partner_name, item_code limit 10000`, w.params);
  return { title: 'Inventory report', columns: invCols, rows,
    summary: [S('Stock lines', rows.length, 'number'), S('Units', sum(rows, 'total_qty'), 'number'), S('Value at cost', sum(rows, 'stock_value_cost')), S('Value at selling rate', sum(rows, 'stock_value_rate'))] };
};

const lowStock = async (f) => {
  const w = invFilter(f, 'total_qty <= min_stock');
  const { rows } = await query(`select * from v_inventory ${w.clause} order by total_qty, item_code limit 10000`, w.params);
  return { title: 'Low stock report (total stock at or below minimum level)',
    columns: [...invCols.slice(0, 8), col('min_stock', 'Min level', 'number'), col('vendor_name', 'Vendor')], rows, summary: [S('Low stock lines', rows.length, 'number')] };
};

const godownStock = async (f) => {
  const w = new Where()
  .add('gi.quantity > 0')
  .add('gi.workspace = ?', f.workspace);
  if (f.partnerId) w.add('v.partner_id = ?', f.partnerId);
  if (f.q) w.add('(v.item_code ilike ? or v.gen_number ilike ? or v.part2 ilike ?)', contains(f.q), contains(f.q), contains(f.q));
  const { rows } = await query(
    `select g.name as godown, gi.location, v.partner_name, v.item_code, v.description, v.brand, v.type, gi.quantity as godown_qty, v.cost,
            (gi.quantity * v.cost)::numeric(16,2) as value_cost
     from godown_inventory gi
join v_inventory v
  on v.inventory_id = gi.partner_inventory_id
  and v.workspace = gi.workspace
join godowns g
  on g.id = gi.godown_id
  and g.workspace = gi.workspace
     ${w.clause} order by g.name, gi.location, v.item_code limit 10000`, w.params);
  return { title: 'Godown stock report',
    columns: [col('godown', 'Godown'), col('location', 'Location'), col('partner_name', 'Partner'), col('item_code', 'Item code'), col('description', 'Description'),
      col('brand', 'Brand'), col('type', 'Type'), col('godown_qty', 'Qty', 'number'), col('cost', 'Cost', 'money'), col('value_cost', 'Value at cost', 'money')],
    rows, summary: [S('Units in godown', sum(rows, 'godown_qty'), 'number'), S('Value at cost', sum(rows, 'value_cost'))] };
};

const stockMovements = async (f) => {
  const w = new Where()
  .add(`(m.created_at at time zone 'Asia/Karachi')::date between ? and ?`, f.from, f.to)
  .add('m.workspace = ?', f.workspace);
  if (f.partnerId) w.add('m.partner_id = ?', f.partnerId);
  if (f.q) w.add('(pr.item_code ilike ? or pr.gen_number ilike ?)', contains(f.q), contains(f.q));
  const { rows } = await query(
    `select to_char(m.created_at at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI') as at, m.movement_type, pa.name as partner_name, pr.item_code, pr.description,
            pr.brand, m.location_type, m.quantity, m.balance_after, m.note
     from stock_movements m
join products pr
  on pr.id = m.product_id
  and pr.workspace = m.workspace
join partners pa
  on pa.id = m.partner_id
  and pa.workspace = m.workspace ${w.clause} order by m.id desc limit 10000`, w.params);
  return { title: 'Stock movement report',
    columns: [col('at', 'Date/time'), col('movement_type', 'Type'), col('partner_name', 'Partner'), col('item_code', 'Item code'), col('description', 'Description'),
      col('brand', 'Brand'), col('location_type', 'Bucket'), col('quantity', 'Change', 'number'), col('balance_after', 'Balance', 'number'), col('note', 'Note')],
    rows, summary: [S('Movements', rows.length, 'number')] };
};

const expensesReport = async (f) => {
  const w = new Where()
  .add('e.expense_date between ? and ?', f.from, f.to)
  .add('e.workspace = ?', f.workspace);
  if (f.q) w.add('(e.title ilike ? or e.description ilike ?)', contains(f.q), contains(f.q));
  const { rows } = await query(
    `select to_char(e.expense_date,'YYYY-MM-DD') as date, e.title, coalesce(c.name,'Uncategorised') as category, e.payment_method, e.amount, e.description
     from expenses e
     left join expense_categories c
     on c.id = e.category_id
     and c.workspace = e.workspace
 ${w.clause} order by e.expense_date desc, e.created_at desc limit 10000`, w.params);
  return { title: 'Expense report',
    columns: [col('date', 'Date'), col('title', 'Title'), col('category', 'Category'), col('payment_method', 'Method'), col('amount', 'Amount', 'money'), col('description', 'Description')],
    rows, summary: [S('Total expenses', sum(rows, 'amount'))] };
};

const periodSeries = async (f) => {
  const g = f.groupBy || 'month';

  const sales = await query(
    `select
       ${PERIOD[g]('s.sale_date')} as period,
       count(*)::int as invoices,
       sum(s.total) as revenue,
       sum(s.balance) as outstanding
     from sales s
     where s.status = 'completed'
       and s.sale_date between $1 and $2
       and s.workspace = $3
     group by 1`,
    [f.from, f.to, f.workspace]
  );

  const cogs = await query(
    `select
       ${PERIOD[g]('s.sale_date')} as period,
       sum(si.quantity * si.unit_cost) as cogs
     from sale_items si
     join sales s
       on s.id = si.sale_id
       and s.workspace = si.workspace
     where s.status = 'completed'
       and s.sale_date between $1 and $2
       and s.workspace = $3
       and si.workspace = $3
     group by 1`,
    [f.from, f.to, f.workspace]
  );

  const paid = await query(
    `select
       ${PERIOD[g]("(p.paid_at at time zone 'Asia/Karachi')::date")} as period,
       sum(p.amount) as collected
     from payments p
     join sales s
       on s.id = p.sale_id
       and s.workspace = p.workspace
     where p.voided_at is null
       and s.status = 'completed'
       and (p.paid_at at time zone 'Asia/Karachi')::date between $1 and $2
       and s.workspace = $3
       and p.workspace = $3
     group by 1`,
    [f.from, f.to, f.workspace]
  );

  const exp = await query(
    `select
       ${PERIOD[g]('expense_date')} as period,
       sum(amount) as expenses
     from expenses
     where expense_date between $1 and $2
       and workspace = $3
     group by 1`,
    [f.from, f.to, f.workspace]
  );

  const map = new Map();

  const touch = (p) => {
    if (!map.has(p)) {
      map.set(p, {
        period: p,
        invoices: 0,
        revenue: 0,
        outstanding: 0,
        cogs: 0,
        collected: 0,
        expenses: 0,
      });
    }

    return map.get(p);
  };

  sales.rows.forEach((r) =>
    Object.assign(touch(r.period), {
      invoices: r.invoices,
      revenue: r.revenue,
      outstanding: r.outstanding,
    })
  );

  cogs.rows.forEach((r) => {
    touch(r.period).cogs = r.cogs;
  });

  paid.rows.forEach((r) => {
    touch(r.period).collected = r.collected;
  });

  exp.rows.forEach((r) => {
    touch(r.period).expenses = r.expenses;
  });

  const rows = [...map.values()].sort((a, b) =>
    a.period.localeCompare(b.period)
  );

  rows.forEach((r) => {
    r.gross_profit = r2(r.revenue - r.cogs);
    r.net_profit = r2(r.gross_profit - r.expenses);
  });

  return rows;
};

const revenue = async (f) => {
  const rows = await periodSeries({ ...f, groupBy: f.groupBy || 'month' });
  return { title: 'Revenue report (sales, cash collected and receivables are shown separately)',
    columns: [col('period', 'Period'), col('invoices', 'Invoices', 'number'), col('revenue', 'Net sales revenue', 'money'),
      col('collected', 'Cash collected', 'money'), col('outstanding', 'Outstanding on invoices', 'money')],
    rows, summary: [S('Net sales revenue', sum(rows, 'revenue')), S('Cash collected', sum(rows, 'collected')), S('Outstanding receivable', sum(rows, 'outstanding'))] };
};

const profit = async (f) => {
  const rows = await periodSeries({ ...f, groupBy: f.groupBy || 'month' });
  return { title: 'Cost and profit report',
    columns: [col('period', 'Period'), col('revenue', 'Net revenue', 'money'), col('cogs', 'Cost of goods', 'money'), col('gross_profit', 'Gross profit', 'money'),
      col('expenses', 'Expenses', 'money'), col('net_profit', 'Net profit', 'money')],
    rows, summary: [S('Net revenue', sum(rows, 'revenue')), S('Cost of goods', sum(rows, 'cogs')), S('Gross profit', sum(rows, 'gross_profit')),
      S('Expenses', sum(rows, 'expenses')), S('Net profit', sum(rows, 'net_profit'))] };
};

export const CATALOG = {
  daily_sales: { title: 'Daily sales', description: 'Sales, cost and profit for every day in the range.', run: (f) => salesByPeriod('Daily sales report')({ ...f, groupBy: 'day' }) },
  monthly_sales: { title: 'Monthly sales', description: 'Sales, cost and profit by month.', run: (f) => salesByPeriod('Monthly sales report')({ ...f, groupBy: 'month' }) },
  yearly_sales: { title: 'Yearly sales', description: 'Sales, cost and profit by year.', run: (f) => salesByPeriod('Yearly sales report')({ ...f, groupBy: 'year' }) },
  partner_sales: { title: 'Partner-wise sales', description: 'Internal revenue and profit per partner.', run: partnerSales },
  product_sales: { title: 'Product-wise sales', description: 'Units, revenue and profit per product.', run: productSales },
  inventory: { title: 'Inventory', description: 'All stock lines with value at cost and selling rate.', run: inventory, noDates: true },
  godown_stock: { title: 'Godown stock', description: 'Stock held in godowns by location.', run: godownStock, noDates: true },
  low_stock: { title: 'Low stock', description: 'Lines at or below their minimum level.', run: lowStock, noDates: true },
  stock_movements: { title: 'Stock movements', description: 'Every stock-in, sale, transfer, adjustment and reversal.', run: stockMovements },
  expenses: { title: 'Expenses', description: 'Recorded business expenses.', run: expensesReport },
  revenue: { title: 'Revenue', description: 'Net sales vs cash collected vs outstanding receivables.', run: revenue, groupable: true },
  profit: { title: 'Cost and profit', description: 'Gross and net profit using cost at time of sale.', run: profit, groupable: true },
};
// friendly aliases matching the public API
export const ALIASES = { sales: 'daily_sales' };

export const runReport = async (type, filters, workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw new Error('Invalid workspace');
  }

  const def = CATALOG[ALIASES[type] || type];

  if (!def) return null;

  const range = resolveRange(filters);

  const out = await def.run({
    ...filters,
    ...range,
    workspace,
  });

  return {
    key: ALIASES[type] || type,
    ...out,
    filters: {
      ...range,
      partnerId: filters.partnerId,
      q: filters.q,
      groupBy: filters.groupBy,
    },
  };
};
export { KPAD };
