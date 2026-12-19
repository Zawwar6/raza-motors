import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { invoicePdf } from '../../utils/pdf.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const createRetailerInvoice = async (data, user) => withTransaction(async (client) => {
  await client.query('select pg_advisory_xact_lock(hashtext($1)::bigint)', [data.idempotency_key]);
  const existing = await client.query(
    'select id, invoice_no from retailer_invoices where idempotency_key = $1', [data.idempotency_key]);
  if (existing.rows[0]) return { ...existing.rows[0], duplicate: true };

  const subtotal = data.items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  const invoiceNo = (await client.query('select next_invoice_no() as invoice_no')).rows[0].invoice_no;
  const invoice = (await client.query(
    `insert into retailer_invoices(
  invoice_no, sale_date, subtotal, total, balance,
  payment_status, idempotency_key, created_by
)
values (
  $1,
  coalesce($2::date, public.app_today()),
  $3::numeric,
  $3::numeric,
  $3::numeric,
  case when $3::numeric = 0::numeric then 'paid' else 'unpaid' end,
  $4,
  $5
)
returning id, invoice_no`,
    [invoiceNo, data.sale_date ?? null, subtotal, data.idempotency_key, user.id],
  )).rows[0];

  for (const item of data.items) {
    await client.query(
      'insert into retailer_invoice_items(invoice_id, description, amount) values ($1, $2, $3)',
      [invoice.id, item.description, item.amount],
    );
  }
  await client.query(
    `insert into audit_logs(user_id, action, entity, entity_id, details)
     values ($1, 'retailer_invoice.create', 'retailer_invoices', $2, $3)`,
    [user.id, invoice.id, JSON.stringify({ invoice_no: invoice.invoice_no, total: subtotal })],
  );
  return { ...invoice, duplicate: false };
});

export const updateRetailerInvoice = async (id, data, user) => withTransaction(async (client) => {
  const current = await client.query(
    'select id, invoice_no, status, sale_date, total from retailer_invoices where id = $1 for update', [id]);
  if (!current.rows[0]) throw ApiError.notFound('Retailer invoice not found');
  if (current.rows[0].status !== 'completed') throw ApiError.conflict('Cancelled retailer invoices cannot be edited');

  const previousItems = await client.query(
    'select description, amount from retailer_invoice_items where invoice_id = $1 order by created_at, id', [id]);
  const total = data.items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  await client.query(
    `update retailer_invoices
 set sale_date = coalesce($2::date, sale_date),
     subtotal = $3::numeric,
     total = $3::numeric,
     amount_paid = 0,
     balance = $3::numeric,
     payment_status = case
       when $3::numeric = 0::numeric then 'paid'
       else 'unpaid'
     end
 where id = $1`,
    [id, data.sale_date ?? null, total],
  );
  await client.query('delete from retailer_invoice_items where invoice_id = $1', [id]);
  for (const item of data.items) {
    await client.query(
      'insert into retailer_invoice_items(invoice_id, description, amount) values ($1, $2, $3)',
      [id, item.description, item.amount],
    );
  }
  await client.query(
    `insert into audit_logs(user_id, action, entity, entity_id, details)
     values ($1, 'retailer_invoice.update', 'retailer_invoices', $2, $3)`,
    [user.id, id, JSON.stringify({
      invoice_no: current.rows[0].invoice_no,
      old_total: current.rows[0].total,
      old_items: previousItems.rows,
      total,
      items: data.items,
    })],
  );
  return { id, invoice_no: current.rows[0].invoice_no };
});

export const cancelRetailerInvoice = async (id, { reason }, user) => withTransaction(async (client) => {
  const current = await client.query(
    'select id, invoice_no, status from retailer_invoices where id = $1 for update', [id]);
  if (!current.rows[0]) throw ApiError.notFound('Retailer invoice not found');
  if (current.rows[0].status !== 'completed') throw ApiError.conflict('Retailer invoice is already cancelled');

  await client.query(
    `update retailer_invoices
     set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = nullif(btrim($3), '')
     where id = $1`,
    [id, user.id, reason ?? null],
  );
  await client.query(
    `insert into audit_logs(user_id, action, entity, entity_id, details)
     values ($1, 'retailer_invoice.cancel', 'retailer_invoices', $2, $3)`,
    [user.id, id, JSON.stringify({ invoice_no: current.rows[0].invoice_no, reason: reason ?? null })],
  );
  return { id, invoice_no: current.rows[0].invoice_no };
});

const invoiceSource = `with all_invoices as (
  select s.id, s.invoice_no, s.invoice_type, s.sale_date, s.subtotal, s.discount, s.total,
         s.amount_paid, s.balance, s.payment_method, s.payment_status, s.status, s.created_at,
         c.id as customer_id, c.name as customer_name, c.phone as customer_phone, c.is_walk_in,
         (select count(*)::int from sale_items si where si.sale_id = s.id) as item_count
  from sales s join customers c on c.id = s.customer_id
  union all
  select r.id, r.invoice_no, r.invoice_type, r.sale_date, r.subtotal, 0::numeric as discount, r.total,
         r.amount_paid, r.balance, null::text as payment_method, r.payment_status, r.status, r.created_at,
         null::uuid as customer_id, 'Retailer'::text as customer_name, null::text as customer_phone, false as is_walk_in,
         (select count(*)::int from retailer_invoice_items ri where ri.invoice_id = r.id) as item_count
  from retailer_invoices r
)`;

export const listInvoices = async (f = {}) => {
  const w = new Where();
  if (f.q) w.add('(i.invoice_no ilike ? or i.customer_name ilike ? or coalesce(i.customer_phone, \'\') ilike ?)', contains(f.q), contains(f.q), contains(f.q));
  if (f.invoiceNo) w.add('i.invoice_no ilike ?', contains(f.invoiceNo));
  if (f.customerId) w.add('i.customer_id = ?', f.customerId);
  if (f.from) w.add('i.sale_date >= ?', f.from);
  if (f.to) w.add('i.sale_date <= ?', f.to);
  if (f.status) w.add('i.status = ?', f.status);
  if (f.paymentStatus) w.add('i.payment_status = ?', f.paymentStatus);
  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];
  const { rows } = await query(
    `${invoiceSource}
     select i.*, count(*) over() as _total from all_invoices i ${w.clause}
     order by i.sale_date desc, i.created_at desc limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  const totals = await query(
    `${invoiceSource}
     select coalesce(sum(i.total) filter (where i.status='completed'),0) as total,
            coalesce(sum(i.amount_paid) filter (where i.status='completed'),0) as paid,
            coalesce(sum(i.balance) filter (where i.status='completed'),0) as balance
     from all_invoices i ${w.clause}`,
    w.params,
  );
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit, totals: totals.rows[0] };
};

/**
 * Customer-facing invoice. NOTE: this query deliberately never selects partner columns,
 * so partner names cannot appear on the printed or PDF invoice.
 */
export const getInvoice = async (id) => {
  const s = await query(
    `select s.id, s.invoice_no, s.invoice_type, s.sale_date, s.status, s.subtotal, s.discount, s.total, s.amount_paid, s.balance,
            s.payment_method, s.payment_status, s.notes, c.name as customer_name, c.phone as customer_phone,
            c.address as customer_address, c.is_walk_in
     from sales s join customers c on c.id = s.customer_id where s.id = $1`, [id]);
  const row = s.rows[0];
     if (!row) {
       const retailer = await query(
         `select id, invoice_no, invoice_type, sale_date, status, subtotal, 0::numeric as discount, total,
                 amount_paid, balance, null::text as payment_method, payment_status
          from retailer_invoices where id = $1`, [id]);
       if (!retailer.rows[0]) throw ApiError.notFound('Invoice not found');
       const [items, shop] = await Promise.all([
         query('select description, amount from retailer_invoice_items where invoice_id = $1 order by created_at, id', [id]),
         query('select shop_name, address, phone, email, invoice_footer, currency from shop_settings where id = 1'),
       ]);
       return {
         ...retailer.rows[0],
         customer: null,
         items: items.rows,
         shop: shop.rows[0],
       };
     }
  const [items, shop] = await Promise.all([
    query(`select item_code, description, brand, type, gen_number, quantity, unit_price, discount, line_total
           from sale_items where sale_id = $1 order by created_at, id`, [id]),
    query('select shop_name, address, phone, email, invoice_footer, currency from shop_settings where id = 1'),
  ]);
  const { customer_name, customer_phone, customer_address, is_walk_in, ...sale } = row;
  return {
    ...sale,
    customer: { name: customer_name, phone: customer_phone, address: customer_address, is_walk_in },
    items: items.rows,
    shop: shop.rows[0],
  };
};

export const getInvoicePdf = async (id) => {
  const inv = await getInvoice(id);
  return { buffer: await invoicePdf(inv), invoiceNo: inv.invoice_no };
};
