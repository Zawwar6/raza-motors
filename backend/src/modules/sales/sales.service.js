
import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listSales = async (f = {}, workspace) => {
  if (!workspace || !['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }

  const w = new Where();

  w.add('s.workspace = ?', workspace);

  if (f.q) {
    w.add(
      '(s.invoice_no ilike ? or c.name ilike ? or c.phone ilike ?)',
      contains(f.q),
      contains(f.q),
      contains(f.q)
    );
  }

  if (f.invoiceNo) w.add('s.invoice_no ilike ?', contains(f.invoiceNo));
  if (f.customerId) w.add('s.customer_id = ?', f.customerId);
  if (f.from) w.add('s.sale_date >= ?', f.from);
  if (f.to) w.add('s.sale_date <= ?', f.to);
  if (f.status) w.add('s.status = ?', f.status);
  if (f.paymentStatus) w.add('s.payment_status = ?', f.paymentStatus);

  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `select
       s.id,
       s.invoice_no,
       s.sale_date,
       s.subtotal,
       s.discount,
       s.total,
       s.amount_paid,
       s.balance,
       s.payment_method,
       s.payment_status,
       s.status,
       s.created_at,
       c.id as customer_id,
       c.name as customer_name,
       c.is_walk_in,
       (
         select count(*)::int
         from sale_items si
         where si.sale_id = s.id
           and si.workspace = s.workspace
       ) as item_count,
       count(*) over() as _total
     from sales s
     join customers c
       on c.id = s.customer_id
      and c.workspace = s.workspace
     ${w.clause}
     order by s.sale_date desc, s.created_at desc
     limit $${params.length - 1}
     offset $${params.length}`,
    params
  );

  const totals = await query(
    `select
       coalesce(sum(s.total) filter (where s.status = 'completed'), 0) as total,
       coalesce(sum(s.amount_paid) filter (where s.status = 'completed'), 0) as paid,
       coalesce(sum(s.balance) filter (where s.status = 'completed'), 0) as balance
     from sales s
     join customers c
       on c.id = s.customer_id
      and c.workspace = s.workspace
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

/** INTERNAL sale view (operator only): includes partner and stock-source information. */
export const getSale = async (id, workspace) => {
  if (!workspace || !['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }

  const s = await query(
    `select
       s.*,
       c.name as customer_name,
       c.phone as customer_phone,
       c.is_walk_in
     from sales s
     join customers c
       on c.id = s.customer_id
      and c.workspace = s.workspace
     where s.id = $1
       and s.workspace = $2`,
    [id, workspace]
  );

  if (!s.rows[0]) throw ApiError.notFound('Sale not found');

  const [items, payments] = await Promise.all([
    query(
      `select
         si.*,
         pa.name as partner_name,
         g.name as godown_name,
         (si.net_amount - si.quantity * si.unit_cost) as profit
       from sale_items si
       join partners pa
         on pa.id = si.partner_id
        and pa.workspace = si.workspace
       left join godowns g
         on g.id = si.godown_id
        and g.workspace = si.workspace
       where si.sale_id = $1
         and si.workspace = $2
       order by si.created_at, si.id`,
      [id, workspace]
    ),

    query(
      `select *
       from payments
       where sale_id = $1
         and workspace = $2
       order by paid_at`,
      [id, workspace]
    ),
  ]);

  return {
    ...s.rows[0],
    items: items.rows,
    payments: payments.rows,
  };
};

export const createSale = async (data, user) => {
  const workspace = user?.workspace;

  if (!workspace || !['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }

  return withTransaction(async (client) => {
    const r = await client.query(
      'select create_sale($1) as r',
      [
        JSON.stringify({
          ...data,
          user_id: user.id,
          workspace,
        }),
      ]
    );

    return r.rows[0].r;
  });
};

export const cancelSale = (id, { reason }, user) => {
  if (!user?.workspace) {
    throw ApiError.badRequest('Invalid workspace');
  }

  return withTransaction(async (client) =>
    (
      await client.query(
        'select cancel_sale($1, $2, $3) as r',
        [id, reason ?? null, user.id]
      )
    ).rows[0].r
  );
};

export const addPayment = (id, d, user) => {
  if (!user?.workspace) {
    throw ApiError.badRequest('Invalid workspace');
  }

  return withTransaction(async (client) =>
    (
      await client.query(
        'select add_payment($1, $2, $3, $4, $5, $6) as r',
        [
          id,
          d.amount,
          d.method ?? null,
          d.reference ?? null,
          d.note ?? null,
          user.id,
        ]
      )
    ).rows[0].r
  );
};
