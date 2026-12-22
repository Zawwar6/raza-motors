
import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

const validWorkspace = (workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }
};

export const listExpenses = async (f = {}, workspace) => {
  validWorkspace(workspace);

  const w = new Where();
  w.add('e.workspace = ?', workspace);

  if (f.q) {
    w.add(
      '(e.title ilike ? or e.description ilike ?)',
      contains(f.q),
      contains(f.q)
    );
  }

  if (f.categoryId) w.add('e.category_id = ?', f.categoryId);
  if (f.from) w.add('e.expense_date >= ?', f.from);
  if (f.to) w.add('e.expense_date <= ?', f.to);

  const { page, limit, offset } = parsePage(f);
  const params = [...w.params, limit, offset];

  const [{ rows }, totals] = await Promise.all([
    query(
      `select
         e.*,
         c.name as category_name,
         count(*) over() as _total
       from expenses e
       left join expense_categories c
         on c.id = e.category_id
        and c.workspace = e.workspace
       ${w.clause}
       order by e.expense_date desc, e.created_at desc
       limit $${params.length - 1}
       offset $${params.length}`,
      params
    ),
    query(
      `select coalesce(sum(e.amount), 0) as total
       from expenses e
       ${w.clause}`,
      w.params
    ),
  ]);

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit,
    sum: totals.rows[0].total,
  };
};

export const createExpense = async (d, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  if (d.category_id) {
    const category = await query(
      `select id
       from expense_categories
       where id = $1 and workspace = $2`,
      [d.category_id, workspace]
    );

    if (!category.rows[0]) {
      throw ApiError.badRequest('Invalid expense category');
    }
  }

  return (
    await query(
      `insert into expenses(
         title, category_id, amount, expense_date,
         payment_method, description, created_by, workspace
       )
       values (
         $1, $2, $3,
         coalesce($4::date, public.app_today()),
         $5, $6, $7, $8
       )
       returning *`,
      [
        d.title,
        d.category_id ?? null,
        d.amount,
        d.expense_date ?? null,
        d.payment_method ?? null,
        d.description ?? null,
        user.id,
        workspace,
      ]
    )
  ).rows[0];
};

export const updateExpense = async (id, d, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  const cur = (
    await query(
      `select *
       from expenses
       where id = $1 and workspace = $2`,
      [id, workspace]
    )
  ).rows[0];

  if (!cur) {
    throw ApiError.notFound('Expense not found');
  }

  const m = { ...cur, ...d };

  if (m.category_id) {
    const category = await query(
      `select id
       from expense_categories
       where id = $1 and workspace = $2`,
      [m.category_id, workspace]
    );

    if (!category.rows[0]) {
      throw ApiError.badRequest('Invalid expense category');
    }
  }

  return (
    await query(
      `update expenses
       set title = $3,
           category_id = $4,
           amount = $5,
           expense_date = $6,
           payment_method = $7,
           description = $8
       where id = $1 and workspace = $2
       returning *`,
      [
        id,
        workspace,
        m.title,
        m.category_id,
        m.amount,
        m.expense_date,
        m.payment_method,
        m.description,
      ]
    )
  ).rows[0];
};

export const deleteExpense = async (id, user) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  const r = await query(
    `delete from expenses
     where id = $1 and workspace = $2`,
    [id, workspace]
  );

  if (!r.rowCount) {
    throw ApiError.notFound('Expense not found');
  }

  return { deleted: true };
};

export const summary = async (
  { groupBy = 'day', from, to } = {},
  workspace
) => {
  validWorkspace(workspace);

  const w = new Where();
  w.add('workspace = ?', workspace);

  if (from) w.add('expense_date >= ?', from);
  if (to) w.add('expense_date <= ?', to);

  const key =
    groupBy === 'month'
      ? "to_char(expense_date, 'YYYY-MM')"
      : "to_char(expense_date, 'YYYY-MM-DD')";

  const { rows } = await query(
    `select
       ${key} as period,
       sum(amount) as total,
       count(*)::int as count
     from expenses
     ${w.clause}
     group by 1
     order by 1 desc`,
    w.params
  );

  return rows;
};

export const listCategories = async (workspace) => {
  validWorkspace(workspace);

  return (
    await query(
      `select *
       from expense_categories
       where workspace = $1
       order by name`,
      [workspace]
    )
  ).rows;
};

export const createCategory = async (d, workspace) => {
  validWorkspace(workspace);

  return (
    await query(
      `insert into expense_categories(name, workspace)
       values ($1, $2)
       returning *`,
      [d.name, workspace]
    )
  ).rows[0];
};

export const updateCategory = async (id, d, workspace) => {
  validWorkspace(workspace);

  const r = await query(
    `update expense_categories
     set name = coalesce($3, name),
         is_active = coalesce($4, is_active)
     where id = $1 and workspace = $2
     returning *`,
    [id, workspace, d.name ?? null, d.is_active ?? null]
  );

  if (!r.rows[0]) {
    throw ApiError.notFound('Category not found');
  }

  return r.rows[0];
};
