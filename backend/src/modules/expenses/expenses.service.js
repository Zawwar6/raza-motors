import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listExpenses = async (f = {}) => {
  const w = new Where();
  if (f.q) w.add('(e.title ilike ? or e.description ilike ?)', contains(f.q), contains(f.q));
  if (f.categoryId) w.add('e.category_id = ?', f.categoryId);
  if (f.from) w.add('e.expense_date >= ?', f.from);
  if (f.to) w.add('e.expense_date <= ?', f.to);
  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];
  const [{ rows }, totals] = await Promise.all([
    query(`select e.*, c.name as category_name, count(*) over() as _total from expenses e left join expense_categories c on c.id = e.category_id
           ${w.clause} order by e.expense_date desc, e.created_at desc limit $${params.length - 1} offset $${params.length}`, params),
    query(`select coalesce(sum(e.amount),0) as total from expenses e ${w.clause}`, w.params),
  ]);
  return { items: rows.map(({ _total, ...r }) => r), total: rows[0]?._total ?? 0, page, limit, sum: totals.rows[0].total };
};

export const createExpense = async (d, user) => (await query(
  `insert into expenses(title, category_id, amount, expense_date, payment_method, description, created_by)
   values ($1,$2,$3,coalesce($4::date, public.app_today()),$5,$6,$7) returning *`,
  [d.title, d.category_id ?? null, d.amount, d.expense_date ?? null, d.payment_method ?? null, d.description ?? null, user.id])).rows[0];

export const updateExpense = async (id, d) => {
  const cur = (await query('select * from expenses where id = $1', [id])).rows[0];
  if (!cur) throw ApiError.notFound('Expense not found');
  const m = { ...cur, ...d };
  return (await query(
    'update expenses set title=$2, category_id=$3, amount=$4, expense_date=$5, payment_method=$6, description=$7 where id=$1 returning *',
    [id, m.title, m.category_id, m.amount, m.expense_date, m.payment_method, m.description])).rows[0];
};

export const deleteExpense = async (id) => {
  const r = await query('delete from expenses where id = $1', [id]);
  if (!r.rowCount) throw ApiError.notFound('Expense not found');
  return { deleted: true };
};

export const summary = async ({ groupBy = 'day', from, to }) => {
  const w = new Where();
  if (from) w.add('expense_date >= ?', from);
  if (to) w.add('expense_date <= ?', to);
  const key = groupBy === 'month' ? "to_char(expense_date, 'YYYY-MM')" : "to_char(expense_date, 'YYYY-MM-DD')";
  const { rows } = await query(`select ${key} as period, sum(amount) as total, count(*)::int as count from expenses ${w.clause} group by 1 order by 1 desc`, w.params);
  return rows;
};

export const listCategories = async () => (await query('select * from expense_categories order by name')).rows;
export const createCategory = async (d) => (await query('insert into expense_categories(name) values ($1) returning *', [d.name])).rows[0];
export const updateCategory = async (id, d) => {
  const r = await query('update expense_categories set name = coalesce($2,name), is_active = coalesce($3,is_active) where id = $1 returning *', [id, d.name ?? null, d.is_active ?? null]);
  if (!r.rows[0]) throw ApiError.notFound('Category not found');
  return r.rows[0];
};
