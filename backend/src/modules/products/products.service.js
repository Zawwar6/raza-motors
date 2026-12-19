import { query, withTransaction } from '../../config/database.js';
import { pick, buildSet, audit } from '../../utils/sql.js';
import { ApiError } from '../../utils/ApiError.js';
import { findOrCreateProduct, createLine } from '../inventory/inventory.service.js';

export const getProduct = async (id) => {
  const p = await query('select * from products where id = $1', [id]);
  if (!p.rows[0]) throw ApiError.notFound('Product not found');
  const lines = await query('select * from v_inventory where product_id = $1 order by partner_name', [id]);
  const sold = await query(
    `select coalesce(sum(si.quantity),0)::int as units, coalesce(sum(si.net_amount),0) as revenue
     from sale_items si join sales s on s.id = si.sale_id where si.product_id = $1 and s.status = 'completed'`, [id]);
  return { ...p.rows[0], inventory: lines.rows, sold: sold.rows[0] };
};

/**
 * Add Product: the product identity (item code + brand + type + genuine number) is found or created,
 * then a stock line is created for the selected partner. Existing identical partner lines are rejected,
 * but a different brand/type/genuine number with the same item code is a separate product.
 */
export const createProduct = (data, user) => withTransaction(async (client) => {
  const { product, created } = await findOrCreateProduct(client, data);
  const dup = await client.query('select 1 from partner_inventory where product_id = $1 and partner_id = $2', [product.id, data.partner_id]);
  if (dup.rows[0]) throw ApiError.conflict('This partner already has this exact product (same item code, brand, type and genuine number). Edit its stock record instead.');
  const inventoryId = await createLine(client, { ...data, product_id: product.id }, user.id);
  await audit(client, user.id, 'product.create', 'products', product.id, { item_code: data.item_code, reusedExisting: !created });
  return { product_id: product.id, inventory_id: inventoryId, product_reused: !created };
});

export const updateProduct = (id, data, user) => withTransaction(async (client) => {
  const fields = pick(data, ['item_code', 'description', 'brand', 'gen_number', 'type', 'size_id', 'size_od', 'size_wt', 'size_th', 'is_active']);
  if (!Object.keys(fields).length) throw ApiError.badRequest('Nothing to update');
  const { sql, params } = buildSet(fields, 2);
  const r = await client.query(`update products set ${sql} where id = $1 returning id`, [id, ...params]);
  if (!r.rowCount) throw ApiError.notFound('Product not found');
  await audit(client, user.id, 'product.update', 'products', id, fields);
  return { id };
});

/** Products referenced by invoices or stock history are archived, never hard-deleted. Stock must be zero. */

export const deleteProduct = (id, user) => withTransaction(async (client) => {
  const p = await client.query(
    'select id from products where id = $1',
    [id]
  );

  if (!p.rows[0]) {
    throw ApiError.notFound('Product not found');
  }

  const refs = await client.query(
    `select
      (select count(*) from sale_items where product_id = $1)::int as sales,
      (select count(*) from stock_movements where product_id = $1)::int as moves`,
    [id]
  );

  if (refs.rows[0].sales > 0 || refs.rows[0].moves > 0) {
    await client.query(
      'update products set is_active = false where id = $1',
      [id]
    );

    await client.query(
      'update partner_inventory set is_active = false where product_id = $1',
      [id]
    );

    await audit(client, user.id, 'product.archive', 'products', id);

    return {
      archived: true,
      message: 'Product archived because it has history.'
    };
  }

  await client.query(
    `delete from godown_inventory
     where partner_inventory_id in (
       select id from partner_inventory where product_id = $1
     )`,
    [id]
  );

  await client.query(
    'delete from partner_inventory where product_id = $1',
    [id]
  );

  await client.query(
    'delete from products where id = $1',
    [id]
  );

  await audit(client, user.id, 'product.delete', 'products', id);

  return { deleted: true };
});

