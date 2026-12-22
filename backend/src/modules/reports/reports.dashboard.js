
import { query } from '../../config/database.js';
import { resolveRange } from '../../utils/dates.js';

const validWorkspace = (workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw new Error('Invalid workspace');
  }

  return workspace;
};

/** All dashboard figures are restricted to the logged-in user's workspace. */
export const dashboard = async (filters = {}, workspace) => {
  workspace = validWorkspace(workspace);

  const { from, to, range } = resolveRange({
    range: 'this_month',
    ...filters,
  });

  const days = Math.min(
    366,
    Math.max(1, (new Date(to) - new Date(from)) / 86400000 + 1)
  );

  const rp = [from, to, workspace];

  const [
    kpi,
    prod,
    stock,
    rangeCogs,
    exp,
    daily,
    monthly,
    yearly,
    byProduct,
    byPartner,
    invDist,
    expCat,
    recentSales,
    recentInvoices,
    lowStock,
    movements,
    topSelling,
  ] = await Promise.all([
    query(
      `select
         coalesce(sum(total) filter (where sale_date = public.app_today()),0) as today_sales,
         coalesce(sum(total) filter (where sale_date >= date_trunc('month', public.app_today())::date),0) as month_sales,
         coalesce(sum(total),0) as total_sales,
         coalesce(sum(total) filter (where sale_date between $1 and $2),0) as range_sales,
         coalesce(count(*) filter (where sale_date between $1 and $2),0)::int as range_invoices,
         coalesce(sum(balance),0) as receivables
       from sales
       where status = 'completed'
         and workspace = $3`,
      rp
    ),

    query(
      `select count(*)::int as products
       from products
       where is_active = true
         and workspace = $1`,
      [workspace]
    ),

    query(
      `select
         coalesce(sum(total_qty),0)::int as units,
         coalesce(sum(shop_qty),0)::int as shop_units,
         coalesce(sum(godown_qty),0)::int as godown_units,
         count(*) filter (where total_qty <= min_stock)::int as low_stock,
         coalesce(sum(stock_value_cost),0) as stock_value,
         count(*)::int as lines
       from v_inventory
       where is_active = true
         and workspace = $1`,
      [workspace]
    ),

    query(
      `select coalesce(sum(si.quantity * si.unit_cost),0) as cogs
       from sale_items si
       join sales s
         on s.id = si.sale_id
        and s.workspace = si.workspace
       where s.status = 'completed'
         and s.sale_date between $1 and $2
         and s.workspace = $3
         and si.workspace = $3`,
      rp
    ),

    query(
      `select coalesce(sum(amount),0) as total
       from expenses
       where expense_date between $1 and $2
         and workspace = $3`,
      rp
    ),

    query(
      `select
         to_char(d::date,'YYYY-MM-DD') as date,
         coalesce(sum(s.total),0) as sales,
         count(s.id)::int as invoices
       from generate_series($1::date, $2::date, '1 day') d
       left join sales s
         on s.sale_date = d::date
        and s.status = 'completed'
        and s.workspace = $3
       group by d
       order by d
       limit ${days}`,
      rp
    ),

    query(
      `select
         to_char(m,'Mon YYYY') as label,
         to_char(m,'YYYY-MM') as month,
         coalesce(sum(s.total),0) as sales
       from generate_series(
         date_trunc('month', public.app_today()) - interval '11 months',
         date_trunc('month', public.app_today()),
         '1 month'
       ) m
       left join sales s
         on date_trunc('month', s.sale_date) = m
        and s.status = 'completed'
        and s.workspace = $1
       group by m
       order by m`,
      [workspace]
    ),

    query(
      `select
         to_char(sale_date,'YYYY') as year,
         sum(total) as sales
       from sales
       where status = 'completed'
         and workspace = $1
       group by 1
       order by 1`,
      [workspace]
    ),

    query(
      `select
         si.item_code,
         max(si.description) as description,
         sum(si.net_amount) as revenue,
         sum(si.quantity)::int as units
       from sale_items si
       join sales s
         on s.id = si.sale_id
        and s.workspace = si.workspace
       where s.status = 'completed'
         and s.sale_date between $1 and $2
         and s.workspace = $3
         and si.workspace = $3
       group by si.item_code
       order by revenue desc
       limit 8`,
      rp
    ),

    query(
      `select
         pa.name as partner,
         sum(si.net_amount) as revenue,
         sum(si.net_amount - si.quantity * si.unit_cost) as profit
       from sale_items si
       join sales s
         on s.id = si.sale_id
        and s.workspace = si.workspace
       join partners pa
         on pa.id = si.partner_id
        and pa.workspace = si.workspace
       where s.status = 'completed'
         and s.sale_date between $1 and $2
         and s.workspace = $3
         and si.workspace = $3
       group by pa.name
       order by revenue desc`,
      rp
    ),

    query(
      `select
         partner_name as partner,
         sum(total_qty)::int as units,
         sum(stock_value_cost) as value
       from v_inventory
       where is_active = true
         and workspace = $1
       group by partner_name
       order by partner_name`,
      [workspace]
    ),

    query(
      `select
         coalesce(c.name,'Uncategorised') as category,
         sum(e.amount) as total
       from expenses e
       left join expense_categories c
         on c.id = e.category_id
        and c.workspace = e.workspace
       where e.expense_date between $1 and $2
         and e.workspace = $3
       group by 1
       order by total desc`,
      rp
    ),

    query(
      `select
         s.invoice_no,
         s.sale_date,
         si.item_code,
         si.description,
         si.quantity,
         si.net_amount as amount,
         pa.name as partner
       from sale_items si
       join sales s
         on s.id = si.sale_id
        and s.workspace = si.workspace
       join partners pa
         on pa.id = si.partner_id
        and pa.workspace = si.workspace
       where s.status = 'completed'
         and s.workspace = $1
         and si.workspace = $1
       order by s.created_at desc, si.id
       limit 8`,
      [workspace]
    ),

    query(
      `select
         s.id,
         s.invoice_no,
         s.sale_date,
         s.total,
         s.amount_paid,
         s.balance,
         s.payment_status,
         c.name as customer_name
       from sales s
       join customers c
         on c.id = s.customer_id
        and c.workspace = s.workspace
       where s.status = 'completed'
         and s.workspace = $1
       order by s.created_at desc
       limit 8`,
      [workspace]
    ),

    query(
      `select
         inventory_id,
         item_code,
         description,
         brand,
         partner_name,
         total_qty,
         min_stock
       from v_inventory
       where is_active = true
         and total_qty <= min_stock
         and workspace = $1
       order by total_qty, item_code
       limit 8`,
      [workspace]
    ),

    query(
      `select
         m.created_at,
         m.movement_type,
         m.quantity,
         m.location_type,
         pr.item_code,
         pa.name as partner_name
       from stock_movements m
       join products pr
         on pr.id = m.product_id
        and pr.workspace = m.workspace
       join partners pa
         on pa.id = m.partner_id
        and pa.workspace = m.workspace
       where m.workspace = $1
       order by m.id desc
       limit 8`,
      [workspace]
    ),

    query(
      `select
         si.item_code,
         max(si.description) as description,
         sum(si.quantity)::int as units,
         sum(si.net_amount) as revenue
       from sale_items si
       join sales s
         on s.id = si.sale_id
        and s.workspace = si.workspace
       where s.status = 'completed'
         and s.sale_date between $1 and $2
         and s.workspace = $3
         and si.workspace = $3
       group by si.item_code
       order by units desc
       limit 8`,
      rp
    ),
  ]);

  const k = kpi.rows[0];
  const hasInventory = Number(stock.rows[0].lines) > 0;

  const grossProfit = hasInventory
    ? Number(k.range_sales) - Number(rangeCogs.rows[0].cogs)
    : 0;

  const estimatedProfit = hasInventory
    ? grossProfit - Number(exp.rows[0].total)
    : 0;

  return {
    range: { from, to, range },
    kpis: {
      todaySales: k.today_sales,
      monthSales: k.month_sales,
      totalSales: k.total_sales,
      rangeSales: k.range_sales,
      rangeInvoices: k.range_invoices,
      receivables: k.receivables,
      totalProducts: prod.rows[0].products,
      stockLines: stock.rows[0].lines,
      totalStockUnits: stock.rows[0].units,
      shopUnits: stock.rows[0].shop_units,
      godownUnits: stock.rows[0].godown_units,
      stockValue: stock.rows[0].stock_value,
      lowStock: stock.rows[0].low_stock,
      totalExpenses: exp.rows[0].total,
      grossProfit: Math.round(grossProfit * 100) / 100,
      estimatedProfit: Math.round(estimatedProfit * 100) / 100,
    },
    charts: {
      daily: daily.rows,
      monthly: monthly.rows,
      yearly: yearly.rows,
      byProduct: byProduct.rows,
      byPartner: byPartner.rows,
      inventoryDistribution: invDist.rows,
      expenseOverview: expCat.rows,
    },
    tables: {
      recentSales: recentSales.rows,
      recentInvoices: recentInvoices.rows,
      lowStock: lowStock.rows,
      recentMovements: movements.rows,
      topSelling: topSelling.rows,
    },
  };
};
