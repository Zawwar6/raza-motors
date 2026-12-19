import { query } from '../../config/database.js';
import { parsePage } from '../../utils/http.js';

export const getSettings = async () => (await query('select * from shop_settings where id = 1')).rows[0];

export const updateSettings = async (d) => {
  const cur = await getSettings();
  const m = { ...cur, ...d };
  return (await query(
    `update shop_settings set shop_name=$1, address=$2, phone=$3, email=$4, invoice_footer=$5, invoice_prefix=$6,
       currency=$7, payment_methods=$8 where id = 1 returning *`,
    [m.shop_name, m.address, m.phone, m.email, m.invoice_footer, m.invoice_prefix, m.currency, JSON.stringify(m.payment_methods)])).rows[0];
};

export const auditLogs = async (f) => {
  const { page, limit, offset } = parsePage(f, { defaultLimit: 50 });
  const { rows } = await query(
    `select a.*, p.full_name as user_name, count(*) over() as _total from audit_logs a left join profiles p on p.id = a.user_id
     order by a.id desc limit $1 offset $2`, [limit, offset]);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit };
};
