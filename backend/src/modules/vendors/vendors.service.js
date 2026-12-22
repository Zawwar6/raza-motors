
import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { Where, contains } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';

export const listVendors = async (f = {}, workspace) => {
  const w = new Where()
    .add('v.workspace = ?', workspace)
    .add('v.is_active');

  if (f.q) {
    w.add(
      '(v.name ilike ? or v.contact_person ilike ? or v.phone ilike ?)',
      contains(f.q),
      contains(f.q),
      contains(f.q)
    );
  }

  const { page, limit, offset } = parsePage(f, { defaultLimit: 50 });
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `SELECT
       v.*,
       (
         SELECT COUNT(*)::int
         FROM partner_inventory pi
         WHERE pi.vendor_id = v.id
           AND pi.workspace = $1
           AND pi.is_active
       ) AS product_count,
       (
         SELECT COALESCE(SUM(m.quantity), 0)::int
         FROM stock_movements m
         WHERE m.vendor_id = v.id
           AND m.workspace = $1
           AND m.movement_type = 'stock_in'
       ) AS units_supplied,
       COUNT(*) OVER() AS _total
     FROM vendors v
     ${w.clause}
     ORDER BY v.name
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(({ _total, ...r }) => r),
    total: rows[0]?._total ?? 0,
    page,
    limit
  };
};

export const getVendor = async (id, workspace) => {
  const v = await query(
    `SELECT *
     FROM vendors
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  );

  if (!v.rows[0]) {
    throw ApiError.notFound('Vendor not found');
  }

  const [products, purchases] = await Promise.all([
    query(
      `SELECT *
       FROM v_inventory
       WHERE vendor_id = $1
         AND workspace = $2
         AND is_active
       ORDER BY item_code, partner_name`,
      [id, workspace]
    ),

    query(
      `SELECT
         m.created_at,
         m.quantity,
         m.location_type,
         m.movement_type,
         m.note,
         pr.item_code,
         pr.description,
         pr.brand,
         pa.name AS partner_name,
         pi.cost AS current_cost
       FROM stock_movements m
       JOIN products pr
         ON pr.id = m.product_id
         AND pr.workspace = m.workspace
       JOIN partners pa
         ON pa.id = m.partner_id
         AND pa.workspace = m.workspace
       JOIN partner_inventory pi
         ON pi.id = m.partner_inventory_id
         AND pi.workspace = m.workspace
       WHERE m.vendor_id = $1
         AND m.workspace = $2
         AND m.movement_type IN ('stock_in', 'import')
       ORDER BY m.id DESC
       LIMIT 200`,
      [id, workspace]
    )
  ]);

  return {
    ...v.rows[0],
    products: products.rows,
    purchases: purchases.rows
  };
};

export const createVendor = async (d, workspace) => {
  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  return (await query(
    `INSERT INTO vendors
      (name, contact_person, phone, email, address, notes, workspace)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      d.name,
      d.contact_person ?? null,
      d.phone ?? null,
      d.email ?? null,
      d.address ?? null,
      d.notes ?? null,
      workspace
    ]
  )).rows[0];
};

export const updateVendor = async (id, d, workspace) => {
  const cur = (await query(
    `SELECT *
     FROM vendors
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  )).rows[0];

  if (!cur) {
    throw ApiError.notFound('Vendor not found');
  }

  const m = { ...cur, ...d };

  return (await query(
    `UPDATE vendors
     SET name = $3,
         contact_person = $4,
         phone = $5,
         email = $6,
         address = $7,
         notes = $8,
         is_active = $9
     WHERE id = $1 AND workspace = $2
     RETURNING *`,
    [
      id,
      workspace,
      m.name,
      m.contact_person,
      m.phone,
      m.email,
      m.address,
      m.notes,
      m.is_active
    ]
  )).rows[0];
};

/**
 * A vendor linked to stock lines or stock history is archived
 * rather than deleted.
 */
export const deleteVendor = async (id, workspace) => {
  const refs = (await query(
    `SELECT
       (SELECT COUNT(*)
        FROM partner_inventory
        WHERE vendor_id = $1 AND workspace = $2)::int AS lines,
       (SELECT COUNT(*)
        FROM stock_movements
        WHERE vendor_id = $1 AND workspace = $2)::int AS moves`,
    [id, workspace]
  )).rows[0];

  const exists = await query(
    'SELECT id FROM vendors WHERE id = $1 AND workspace = $2',
    [id, workspace]
  );

  if (!exists.rowCount) {
    throw ApiError.notFound('Vendor not found');
  }

  if (refs.lines > 0 || refs.moves > 0) {
    await query(
      `UPDATE vendors
       SET is_active = false
       WHERE id = $1 AND workspace = $2`,
      [id, workspace]
    );

    return {
      archived: true,
      message: 'This vendor is linked to products or stock history, so it was archived instead of deleted.'
    };
  }

  await query(
    'DELETE FROM vendors WHERE id = $1 AND workspace = $2',
    [id, workspace]
  );

  return { deleted: true };
};
