
import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { parsePage } from '../../utils/http.js';

const validWorkspace = (workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }
};

export const getSettings = async (workspace) => {
  validWorkspace(workspace);

  return (
    await query(
      'select * from shop_settings where workspace = $1',
      [workspace]
    )
  ).rows[0] ?? null;
};

export const updateSettings = async (d, workspace) => {
  validWorkspace(workspace);

  return withTransaction(async (client) => {
    await client.query(
      "select pg_advisory_xact_lock(hashtext('shop_settings_workspace'))"
    );

    const current = (
      await client.query(
        'select * from shop_settings where workspace = $1 for update',
        [workspace]
      )
    ).rows[0];

    const m = {
      shop_name: d.shop_name ?? current?.shop_name ?? null,
      address: d.address ?? current?.address ?? null,
      phone: d.phone ?? current?.phone ?? null,
      email: d.email ?? current?.email ?? null,
      invoice_footer: d.invoice_footer ?? current?.invoice_footer ?? null,
      invoice_prefix:
        d.invoice_prefix ??
        current?.invoice_prefix ??
        (workspace === 'shop' ? 'RM' : 'GD'),
      currency: d.currency ?? current?.currency ?? 'PKR',
      payment_methods:
        d.payment_methods ??
        current?.payment_methods ??
        [],
    };

    if (current) {
      return (
        await client.query(
          `update shop_settings
           set shop_name = $2,
               address = $3,
               phone = $4,
               email = $5,
               invoice_footer = $6,
               invoice_prefix = $7,
               currency = $8,
               payment_methods = $9,
               updated_at = now()
           where workspace = $1
           returning *`,
          [
            workspace,
            m.shop_name,
            m.address,
            m.phone,
            m.email,
            m.invoice_footer,
            m.invoice_prefix,
            m.currency,
            JSON.stringify(m.payment_methods),
          ]
        )
      ).rows[0];
    }

    return (
      await client.query(
        `insert into shop_settings(
           id, shop_name, address, phone, email,
           invoice_footer, invoice_prefix, currency,
           payment_methods, workspace
         )
         values (
           (select coalesce(max(id), 0) + 1 from shop_settings),
           $1, $2, $3, $4, $5, $6, $7, $8, $9
         )
         returning *`,
        [
          m.shop_name,
          m.address,
          m.phone,
          m.email,
          m.invoice_footer,
          m.invoice_prefix,
          m.currency,
          JSON.stringify(m.payment_methods),
          workspace,
        ]
      )
    ).rows[0];
  });
};

export const auditLogs = async (f = {}, workspace) => {
  validWorkspace(workspace);

  const { page, limit, offset } = parsePage(f, {
    defaultLimit: 50,
  });

  const { rows } = await query(
    `select
       a.*,
       p.full_name as user_name,
       count(*) over() as _total
     from audit_logs a
     left join profiles p
       on p.id = a.user_id
      and p.workspace = a.workspace
     where a.workspace = $1
     order by a.id desc
     limit $2 offset $3`,
    [workspace, limit, offset]
  );

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit,
  };
};
