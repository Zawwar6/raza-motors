
import { query, withTransaction } from '../../config/database.js';
import { pick, buildSet } from '../../utils/sql.js';
import { ApiError } from '../../utils/ApiError.js';
import { findOrCreateProduct, createLine } from '../inventory/inventory.service.js';

export const getProduct = async (id, workspace) => {
  const p = await query(
    `SELECT *
     FROM products
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  );

  if (!p.rows[0]) throw ApiError.notFound('Product not found');

  const lines = await query(
    `SELECT *
     FROM v_inventory
     WHERE product_id = $1 AND workspace = $2
     ORDER BY partner_name`,
    [id, workspace]
  );

  const sold = await query(
    `SELECT
       COALESCE(SUM(si.quantity), 0)::int AS units,
       COALESCE(SUM(si.net_amount), 0) AS revenue
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     WHERE si.product_id = $1
       AND si.workspace = $2
       AND s.workspace = $2
       AND s.status = 'completed'`,
    [id, workspace]
  );

  return {
    ...p.rows[0],
    inventory: lines.rows,
    sold: sold.rows[0]
  };
};

/**
 * Add Product:
 * Product identity is found or created inside the user's workspace.
 * Stock is created for the selected partner in the same workspace.
 */
export const createProduct = (data, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const { product, created } = await findOrCreateProduct(
    client,
    data,
    workspace
  );

  const dup = await client.query(
    `SELECT 1
     FROM partner_inventory
     WHERE product_id = $1
       AND partner_id = $2
       AND workspace = $3`,
    [product.id, data.partner_id, workspace]
  );

  if (dup.rows[0]) {
    throw ApiError.conflict(
      'This partner already has this exact product (same item code, brand, type and genuine number). Edit its stock record instead.'
    );
  }

  const inventoryId = await createLine(
    client,
    { ...data, product_id: product.id },
    user.id,
    workspace
  );

  await client.query(
    `INSERT INTO audit_logs
      (user_id, action, entity, entity_id, details, workspace)
     VALUES ($1, 'product.create', 'products', $2, $3, $4)`,
    [
      user.id,
      product.id,
      JSON.stringify({
        item_code: data.item_code,
        reusedExisting: !created
      }),
      workspace
    ]
  );

  return {
    product_id: product.id,
    inventory_id: inventoryId,
    product_reused: !created
  };
});

export const updateProduct = (id, data, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const fields = pick(data, [
    'item_code',
    'description',
    'brand',
    'gen_number',
    'type',
    'size_id',
    'size_od',
    'size_wt',
    'size_th',
    'is_active'
  ]);

  if (!Object.keys(fields).length) {
    throw ApiError.badRequest('Nothing to update');
  }

  const { sql, params } = buildSet(fields, 3);

  const r = await client.query(
    `UPDATE products
     SET ${sql}
     WHERE id = $1 AND workspace = $2
     RETURNING id`,
    [id, workspace, ...params]
  );

  if (!r.rowCount) {
    throw ApiError.notFound('Product not found');
  }

  await client.query(
    `INSERT INTO audit_logs
      (user_id, action, entity, entity_id, details, workspace)
     VALUES ($1, 'product.update', 'products', $2, $3, $4)`,
    [user.id, id, JSON.stringify(fields), workspace]
  );

  return { id };
});

/**
 * Products referenced by invoices or stock history are archived,
 * never hard-deleted. Stock must be zero.
 */

/**
 * Products are archived instead of hard-deleted.
 * Existing stock, invoices and history remain untouched.
 */
export const deleteProduct = (id, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const p = await client.query(
    `SELECT id, is_active
     FROM products
     WHERE id = $1 AND workspace = $2
     FOR UPDATE`,
    [id, workspace]
  );

  if (!p.rows[0]) {
    throw ApiError.notFound('Product not found');
  }

  if (!p.rows[0].is_active) {
    throw ApiError.badRequest('Product is already inactive');
  }

  await client.query(
    `UPDATE products
     SET is_active = false
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  );

  await client.query(
    `UPDATE partner_inventory
     SET is_active = false
     WHERE product_id = $1 AND workspace = $2`,
    [id, workspace]
  );

  await client.query(
    `INSERT INTO audit_logs
      (user_id, action, entity, entity_id, details, workspace)
     VALUES ($1, 'product.archive', 'products', $2, $3, $4)`,
    [
      user.id,
      id,
      JSON.stringify({ reason: 'Product deactivated by user' }),
      workspace
    ]
  );

  return {
    archived: true,
    message: 'Product deactivated successfully. Stock and invoice history preserved.'
  };
});

