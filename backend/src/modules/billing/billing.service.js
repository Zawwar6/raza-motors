
import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { invoicePdf } from '../../utils/pdf.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

const validWorkspace = (workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }
};

export const createRetailerInvoice = async (data, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  return withTransaction(async (client) => {
    await client.query(
      'select pg_advisory_xact_lock(hashtext($1)::bigint)',
      [`${workspace}:${data.idempotency_key}`]
    );

    const existing = await client.query(
      `select id, invoice_no
       from retailer_invoices
       where idempotency_key = $1
         and workspace = $2`,
      [data.idempotency_key, workspace]
    );

    if (existing.rows[0]) {
      return { ...existing.rows[0], duplicate: true };
    }

    const subtotal =
      data.items.reduce(
        (sum, item) => sum + Math.round(item.amount * 100),
        0
      ) / 100;

    const invoiceNo = (
      await client.query(
        'select next_invoice_no($1) as invoice_no',
        [workspace]
      )
    ).rows[0].invoice_no;

    const invoice = (
      await client.query(
        `insert into retailer_invoices(
           invoice_no, sale_date, subtotal, total, balance,
           payment_status, idempotency_key, created_by, workspace
         )
         values (
           $1,
           coalesce($2::date, public.app_today()),
           $3::numeric,
           $3::numeric,
           $3::numeric,
           case when $3::numeric = 0::numeric then 'paid' else 'unpaid' end,
           $4,
           $5,
           $6
         )
         returning id, invoice_no`,
        [
          invoiceNo,
          data.sale_date ?? null,
          subtotal,
          data.idempotency_key,
          user.id,
          workspace,
        ]
      )
    ).rows[0];

    for (const item of data.items) {
      await client.query(
        `insert into retailer_invoice_items(
           invoice_id, description, amount, workspace
         )
         values ($1, $2, $3, $4)`,
        [invoice.id, item.description, item.amount, workspace]
      );
    }

    await client.query(
      `insert into audit_logs(
         user_id, action, entity, entity_id, details, workspace
       )
       values ($1, 'retailer_invoice.create', 'retailer_invoices', $2, $3, $4)`,
      [
        user.id,
        invoice.id,
        JSON.stringify({
          invoice_no: invoice.invoice_no,
          total: subtotal,
        }),
        workspace,
      ]
    );

    return { ...invoice, duplicate: false };
  });
};

export const updateRetailerInvoice = async (id, data, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  return withTransaction(async (client) => {
    const current = await client.query(
      `select id, invoice_no, status, sale_date, total
       from retailer_invoices
       where id = $1 and workspace = $2
       for update`,
      [id, workspace]
    );

    if (!current.rows[0]) {
      throw ApiError.notFound('Retailer invoice not found');
    }

    if (current.rows[0].status !== 'completed') {
      throw ApiError.conflict(
        'Cancelled retailer invoices cannot be edited'
      );
    }

    const previousItems = await client.query(
      `select description, amount
       from retailer_invoice_items
       where invoice_id = $1 and workspace = $2
       order by created_at, id`,
      [id, workspace]
    );

    const total =
      data.items.reduce(
        (sum, item) => sum + Math.round(item.amount * 100),
        0
      ) / 100;

    await client.query(
      `update retailer_invoices
       set sale_date = coalesce($3::date, sale_date),
           subtotal = $4::numeric,
           total = $4::numeric,
           amount_paid = 0,
           balance = $4::numeric,
           payment_status = case
             when $4::numeric = 0::numeric then 'paid'
             else 'unpaid'
           end
       where id = $1 and workspace = $2`,
      [id, workspace, data.sale_date ?? null, total]
    );

    await client.query(
      `delete from retailer_invoice_items
       where invoice_id = $1 and workspace = $2`,
      [id, workspace]
    );

    for (const item of data.items) {
      await client.query(
        `insert into retailer_invoice_items(
           invoice_id, description, amount, workspace
         )
         values ($1, $2, $3, $4)`,
        [id, item.description, item.amount, workspace]
      );
    }

    await client.query(
      `insert into audit_logs(
         user_id, action, entity, entity_id, details, workspace
       )
       values ($1, 'retailer_invoice.update', 'retailer_invoices', $2, $3, $4)`,
      [
        user.id,
        id,
        JSON.stringify({
          invoice_no: current.rows[0].invoice_no,
          old_total: current.rows[0].total,
          old_items: previousItems.rows,
          total,
          items: data.items,
        }),
        workspace,
      ]
    );

    return {
      id,
      invoice_no: current.rows[0].invoice_no,
    };
  });
};

export const cancelRetailerInvoice = async (id, { reason }, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  return withTransaction(async (client) => {
    const current = await client.query(
      `select id, invoice_no, status
       from retailer_invoices
       where id = $1 and workspace = $2
       for update`,
      [id, workspace]
    );

    if (!current.rows[0]) {
      throw ApiError.notFound('Retailer invoice not found');
    }

    if (current.rows[0].status !== 'completed') {
      throw ApiError.conflict(
        'Retailer invoice is already cancelled'
      );
    }

    await client.query(
      `update retailer_invoices
       set status = 'cancelled',
           cancelled_at = now(),
           cancelled_by = $3,
           cancel_reason = nullif(btrim($4), '')
       where id = $1 and workspace = $2`,
      [id, workspace, user.id, reason ?? null]
    );

    await client.query(
      `insert into audit_logs(
         user_id, action, entity, entity_id, details, workspace
       )
       values ($1, 'retailer_invoice.cancel', 'retailer_invoices', $2, $3, $4)`,
      [
        user.id,
        id,
        JSON.stringify({
          invoice_no: current.rows[0].invoice_no,
          reason: reason ?? null,
        }),
        workspace,
      ]
    );

    return {
      id,
      invoice_no: current.rows[0].invoice_no,
    };
  });
};

const invoiceSource = `with all_invoices as (
  select
    s.id, s.invoice_no, s.invoice_type, s.sale_date,
    s.subtotal, s.discount, s.total, s.amount_paid,
    s.balance, s.payment_method, s.payment_status,
    s.status, s.created_at,
    c.id as customer_id,
    c.name as customer_name,
    c.phone as customer_phone,
    c.is_walk_in,
    s.workspace,
    (
      select count(*)::int
      from sale_items si
      where si.sale_id = s.id
        and si.workspace = s.workspace
    ) as item_count
  from sales s
  join customers c
    on c.id = s.customer_id
   and c.workspace = s.workspace

  union all

  select
    r.id, r.invoice_no, r.invoice_type, r.sale_date,
    r.subtotal, 0::numeric as discount, r.total,
    r.amount_paid, r.balance, null::text as payment_method,
    r.payment_status, r.status, r.created_at,
    null::uuid as customer_id,
    'Retailer'::text as customer_name,
    null::text as customer_phone,
    false as is_walk_in,
    r.workspace,
    (
      select count(*)::int
      from retailer_invoice_items ri
      where ri.invoice_id = r.id
        and ri.workspace = r.workspace
    ) as item_count
  from retailer_invoices r
)`;

export const listInvoices = async (f = {}, workspace) => {
  validWorkspace(workspace);

  const w = new Where();
  w.add('i.workspace = ?', workspace);

  if (f.q) {
    w.add(
      `(i.invoice_no ilike ?
        or i.customer_name ilike ?
        or coalesce(i.customer_phone, '') ilike ?)`,
      contains(f.q),
      contains(f.q),
      contains(f.q)
    );
  }

  if (f.invoiceNo) {
    w.add('i.invoice_no ilike ?', contains(f.invoiceNo));
  }

  if (f.customerId) {
    w.add('i.customer_id = ?', f.customerId);
  }

  if (f.from) w.add('i.sale_date >= ?', f.from);
  if (f.to) w.add('i.sale_date <= ?', f.to);
  if (f.status) w.add('i.status = ?', f.status);
  if (f.paymentStatus) {
    w.add('i.payment_status = ?', f.paymentStatus);
  }

  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `${invoiceSource}
     select i.*, count(*) over() as _total
     from all_invoices i
     ${w.clause}
     order by i.sale_date desc, i.created_at desc
     limit $${params.length - 1}
     offset $${params.length}`,
    params
  );

  const totals = await query(
    `${invoiceSource}
     select
       coalesce(sum(i.total) filter (where i.status = 'completed'), 0) as total,
       coalesce(sum(i.amount_paid) filter (where i.status = 'completed'), 0) as paid,
       coalesce(sum(i.balance) filter (where i.status = 'completed'), 0) as balance
     from all_invoices i
     ${w.clause}`,
    w.params
  );

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit,
    totals: totals.rows[0],
  };
};

/**
 * Customer-facing invoice.
 * Partner names are deliberately excluded from printed/PDF invoices.
 */
export const getInvoice = async (id, workspace) => {
  validWorkspace(workspace);

  const s = await query(
    `select
       s.id, s.invoice_no, s.invoice_type, s.sale_date,
       s.status, s.subtotal, s.discount, s.total,
       s.amount_paid, s.balance, s.payment_method,
       s.payment_status, s.notes,
       c.name as customer_name,
       c.phone as customer_phone,
       c.address as customer_address,
       c.is_walk_in
     from sales s
     join customers c
       on c.id = s.customer_id
      and c.workspace = s.workspace
     where s.id = $1
       and s.workspace = $2`,
    [id, workspace]
  );

  const row = s.rows[0];

  if (!row) {
    const retailer = await query(
      `select
         id, invoice_no, invoice_type, sale_date,
         status, subtotal, 0::numeric as discount,
         total, amount_paid, balance,
         null::text as payment_method,
         payment_status
       from retailer_invoices
       where id = $1 and workspace = $2`,
      [id, workspace]
    );

    if (!retailer.rows[0]) {
      throw ApiError.notFound('Invoice not found');
    }

    const [items, shop] = await Promise.all([
      query(
        `select description, amount
         from retailer_invoice_items
         where invoice_id = $1 and workspace = $2
         order by created_at, id`,
        [id, workspace]
      ),
      query(
        `select shop_name, address, phone, email,
                invoice_footer, currency
         from shop_settings
         where workspace = $1`,
        [workspace]
      ),
    ]);

    return {
      ...retailer.rows[0],
      customer: null,
      items: items.rows,
      shop: shop.rows[0],
    };
  }

  const [items, shop] = await Promise.all([
    query(
      `select
         item_code, description, brand, type,
         gen_number, quantity, unit_price,
         discount, line_total
       from sale_items
       where sale_id = $1
         and workspace = $2
       order by created_at, id`,
      [id, workspace]
    ),
    query(
      `select shop_name, address, phone, email,
              invoice_footer, currency
       from shop_settings
       where workspace = $1`,
      [workspace]
    ),
  ]);

  const {
    customer_name,
    customer_phone,
    customer_address,
    is_walk_in,
    ...sale
  } = row;

  return {
    ...sale,
    customer: {
      name: customer_name,
      phone: customer_phone,
      address: customer_address,
      is_walk_in,
    },
    items: items.rows,
    shop: shop.rows[0],
  };
};

export const getInvoicePdf = async (id, workspace) => {
  const inv = await getInvoice(id, workspace);

  return {
    buffer: await invoicePdf(inv),
    invoiceNo: inv.invoice_no,
  };
};
