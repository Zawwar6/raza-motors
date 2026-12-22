import { query, withTransaction } from '../../config/database.js';
import { Where, contains, startsWith, normalizeCode, buildSet, pick, audit } from '../../utils/sql.js';
import { parsePage } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';

const SORTS = {
  item_code: 'item_code', partner: 'partner_name', brand: 'brand', qty: 'total_qty', rate: 'rate', updated: 'updated_at',
};
const NORM = (col) => `regexp_replace(lower(coalesce(${col},'')),'[^a-z0-9]','','g')`;

/**
 * Smart search + filtered listing over v_inventory.
 */
export const searchInventory = async (f = {}, workspace) => {
  const w = new Where();

  w.add('workspace = ?', workspace);

  if (!f.includeInactive) w.add('is_active');

  const rank = [];
  const rankParams = [];

  if (f.q) {
    const raw = f.q.trim();
    const norm = normalizeCode(raw);
    const conds = ['item_code ilike ?', 'gen_number ilike ?', 'part2 ilike ?'];
    const vals = [contains(raw), contains(raw), contains(raw)];

    if (norm.length >= 3) {
      conds.push(`${NORM('gen_number')} like ?`, `${NORM('part2')} like ?`);
      vals.push(`%${norm}%`, `%${norm}%`);
    }

    if (f.includeDescription) {
      conds.push('description ilike ?');
      vals.push(contains(raw));
    }

    w.add(`(${conds.join(' or ')})`, ...vals);
    rank.push('(lower(item_code) = lower(?))', `(${NORM('gen_number')} = ?)`, `(${NORM('part2')} = ?)`);
    rankParams.push(raw, norm, norm);
  }

  if (f.partnerId) w.add('partner_id = ?', f.partnerId);
  if (f.brand) w.add('lower(brand) = lower(?)', f.brand);
  if (f.type) w.add('lower(type) = lower(?)', f.type);
  if (f.vendorId) w.add('vendor_id = ?', f.vendorId);

  if (f.location) {
    w.add('(shop_location ilike ? or godown_location ilike ?)',
      contains(f.location), contains(f.location));
  }

  if (f.lowStock) w.add('total_qty <= min_stock');
  if (f.inStock) w.add('total_qty > 0');

  const { page, limit, offset } = parsePage(f);
  const dir = f.dir === 'desc' ? 'desc' : 'asc';
  let orderBy;
  const params = [...w.params];

  if (f.sort && SORTS[f.sort]) {
    orderBy = `${SORTS[f.sort]} ${dir}, item_code, partner_name`;
  } else if (rank.length) {
    const rk = rank.map((r) =>
      r.replace(/\?/g, () => {
        params.push(rankParams.shift());
        return `$${params.length}`;
      })
    );
    orderBy = `${rk.join(' desc, ')} desc, item_code, brand nulls last, partner_name`;
  } else {
    orderBy = 'item_code, brand nulls last, partner_name';
  }

  params.push(limit, offset);

  const { rows } = await query(
    `select *, count(*) over() as _total
     from v_inventory ${w.clause}
     order by ${orderBy}
     limit $${params.length - 1} offset $${params.length}`,
    params
  );

  const total = rows[0]?._total ?? 0;

  return {
    items: rows.map(({ _total, ...r }) => r),
    total,
    page,
    limit
  };
};

/** Auto-complete suggestions across the three searchable fields. */
export const suggest = async (q, workspace) => {
  const term = (q || '').trim();
  if (term.length < 1) return [];

  const { rows } = await query(
    `select value, field from (
       select p.item_code as value, 'item_code' as field, 0 as pri
       from products p
       where p.item_code ilike $1 AND p.workspace = $3

       union
       select p.gen_number, 'gen_number', 0
       from products p
       where p.gen_number ilike $1 AND p.workspace = $3

       union
       select pi.part2, 'part2', 0
       from partner_inventory pi
       where pi.part2 ilike $1 AND pi.workspace = $3

       union
       select p.item_code, 'item_code', 1
       from products p
       where p.item_code ilike $2 AND p.workspace = $3

       union
       select p.gen_number, 'gen_number', 1
       from products p
       where p.gen_number ilike $2 AND p.workspace = $3

       union
       select pi.part2, 'part2', 1
       from partner_inventory pi
       where pi.part2 ilike $2 AND pi.workspace = $3
     ) s
     where value is not null
     order by pri, value
     limit 8`,
    [startsWith(term), contains(term), workspace]
  );

  const seen = new Set();

  return rows.filter((r) => {
    const k = `${r.field}:${r.value}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export const filterOptions = async (workspace) => {
  const [brands, types, partners, locations] = await Promise.all([
    query(
      `select distinct brand as v
       from products
       where workspace = $1
         and brand is not null and brand <> ''
       order by 1`,
      [workspace]
    ),

    query(
      `select distinct type as v
       from products
       where workspace = $1
         and type is not null and type <> ''
       order by 1`,
      [workspace]
    ),

    query(
      `select id, name
       from partners
       where is_active AND workspace = $1
       order by name`,
      [workspace]
    ),

    query(
      `select distinct l as v
       from (
         select shop_location as l
         from partner_inventory
         where workspace = $1

         union all

         select location
         from godown_inventory
         where workspace = $1
       ) x
       where l is not null and l <> ''
       order by 1`,
      [workspace]
    ),
  ]);

  return {
    brands: brands.rows.map((r) => r.v),
    types: types.rows.map((r) => r.v),
    partners: partners.rows,
    locations: locations.rows.map((r) => r.v),
  };
};

export const getLine = async (id, workspace) => {
  const { rows } = await query(
    `select *
     from v_inventory
     where inventory_id = $1
       and workspace = $2`,
    [id, workspace]
  );

  if (!rows[0]) throw ApiError.notFound('Inventory record not found');

  const [godowns, movements] = await Promise.all([
    query(
      `select gi.godown_id, g.name as godown_name,
              gi.quantity, gi.location
       from godown_inventory gi
       join godowns g on g.id = gi.godown_id
       where gi.partner_inventory_id = $1
         and gi.workspace = $2
         and g.workspace = $2
       order by g.name`,
      [id, workspace]
    ),

    listMovements({ inventoryId: id, limit: 15 }, workspace),
  ]);

  return {
    ...rows[0],
    godowns: godowns.rows,
    recent_movements: movements.items,
  };
};

export const summary = async (partnerId, workspace) => {
  const params = [workspace];

  let partnerFilter = '';

  if (partnerId) {
    params.push(partnerId);
    partnerFilter = 'AND partner_id = $2';
  }

  const { rows } = await query(
    `SELECT
       COUNT(*)::int AS lines,
       COALESCE(SUM(shop_qty), 0)::int AS shop_qty,
       COALESCE(SUM(godown_qty), 0)::int AS godown_qty,
       COALESCE(SUM(total_qty), 0)::int AS total_qty,
       COALESCE(SUM(stock_value_cost), 0) AS stock_value_cost,
       COALESCE(SUM(stock_value_rate), 0) AS stock_value_rate,
       COUNT(*) FILTER (WHERE total_qty <= min_stock)::int AS low_stock
     FROM v_inventory
     WHERE is_active
       AND workspace = $1
       ${partnerFilter}`,
    params
  );

  return rows[0];
};

/** Find a product by its identity or create it within the given workspace. */
export const findOrCreateProduct = async (client, p, workspace) => {
  const found = await client.query(
    `SELECT *
     FROM products
     WHERE lower(btrim(item_code)) = lower(btrim($1))
       AND lower(btrim(coalesce(brand,''))) = lower(btrim($2))
       AND lower(btrim(coalesce(type,''))) = lower(btrim($3))
       AND lower(btrim(coalesce(gen_number,''))) = lower(btrim($4))
       AND workspace = $5`,
    [
      p.item_code,
      p.brand || '',
      p.type || '',
      p.gen_number || '',
      workspace
    ]
  );

  if (found.rows[0]) {
    return { product: found.rows[0], created: false };
  }

  const ins = await client.query(
    `INSERT INTO products(
       item_code, description, brand, gen_number,
       type, size_id, size_od, size_wt, size_th, workspace
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      p.item_code,
      p.description ?? null,
      p.brand ?? null,
      p.gen_number ?? null,
      p.type ?? null,
      p.size_id ?? null,
      p.size_od ?? null,
      p.size_wt ?? null,
      p.size_th ?? null,
      workspace
    ]
  );

  return { product: ins.rows[0], created: true };
};

/** Set (or create) a godown location without touching quantity. */
export const setGodownLocation = (client, inventoryId, godownId, location, workspace) =>
  client.query(
    `INSERT INTO godown_inventory(
       partner_inventory_id, godown_id, quantity, location, workspace
     )
     VALUES ($1, $2, 0, $3, $4)
     ON CONFLICT (partner_inventory_id, godown_id)
     DO UPDATE SET location = EXCLUDED.location
     WHERE godown_inventory.workspace = EXCLUDED.workspace`,
    [inventoryId, godownId, location, workspace]
  );

export const defaultGodownId = async (client, workspace) =>
  (
    await client.query(
      `SELECT id
       FROM godowns
       WHERE is_active = true
         AND workspace = $1
       ORDER BY created_at
       LIMIT 1`,
      [workspace]
    )
  ).rows[0]?.id;

/** Create a partner stock line for an existing product, with optional opening stock. */
export const createLine = async (
  client,
  data,
  userId,
  workspace,
  mv = { type: 'stock_in', note: 'Opening stock' }
) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }

  if (workspace === 'shop' && (data.godown_qty > 0 || data.godown_location)) {
    throw ApiError.badRequest('Godown stock cannot be added in Shop workspace');
  }

  if (workspace === 'godown' && data.shop_qty > 0) {
    throw ApiError.badRequest('Shop stock cannot be added in Godown workspace');
  }

  // Verify that all referenced records belong to this workspace.
  const refs = await client.query(
    `SELECT
       EXISTS(
         SELECT 1 FROM products
         WHERE id = $1 AND workspace = $4
       ) AS product_valid,
       EXISTS(
         SELECT 1 FROM partners
         WHERE id = $2 AND workspace = $4
       ) AS partner_valid,
       (
         $3::uuid IS NULL OR EXISTS(
           SELECT 1 FROM vendors
           WHERE id = $3 AND workspace = $4
         )
       ) AS vendor_valid`,
    [data.product_id, data.partner_id, data.vendor_id ?? null, workspace]
  );

  if (!refs.rows[0].product_valid) {
    throw ApiError.badRequest('Product does not belong to this workspace');
  }

  if (!refs.rows[0].partner_valid) {
    throw ApiError.badRequest('Partner does not belong to this workspace');
  }

  if (!refs.rows[0].vendor_valid) {
    throw ApiError.badRequest('Vendor does not belong to this workspace');
  }

  const ins = await client.query(
    `INSERT INTO partner_inventory(
       product_id, partner_id, part2, rate, cost,
       shop_location, vendor_id, min_stock, workspace
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,coalesce($8,10),$9)
     RETURNING id`,
    [
      data.product_id,
      data.partner_id,
      data.part2 ?? null,
      data.rate ?? 0,
      data.cost ?? 0,
      workspace === 'shop' ? data.shop_location ?? null : null,
      data.vendor_id ?? null,
      data.min_stock ?? null,
      workspace
    ]
  );

  const id = ins.rows[0].id;

  if (workspace === 'shop' && data.shop_qty > 0) {
    await client.query('SELECT adjust_stock($1)', [
      JSON.stringify({
        partner_inventory_id: id,
        location: 'shop',
        delta: data.shop_qty,
        movement_type: mv.type,
        vendor_id: data.vendor_id,
        note: mv.note,
        user_id: userId
      })
    ]);
  }

  if (workspace === 'godown') {
    const gid = data.godown_id || await defaultGodownId(client, workspace);

    if (!gid && (data.godown_qty > 0 || data.godown_location)) {
      throw ApiError.badRequest('No active godown found in this workspace');
    }

    if (data.godown_location) {
      await setGodownLocation(client, id, gid, data.godown_location, workspace);
    }

    if (data.godown_qty > 0) {
      await client.query('SELECT adjust_stock($1)', [
        JSON.stringify({
          partner_inventory_id: id,
          location: 'godown',
          godown_id: gid,
          delta: data.godown_qty,
          movement_type: mv.type,
          vendor_id: data.vendor_id,
          note: mv.note,
          user_id: userId
        })
      ]);
    }
  }

  await client.query(
    `INSERT INTO audit_logs(user_id, action, entity, entity_id, details, workspace)
     VALUES ($1, 'inventory.create', 'partner_inventory', $2, $3, $4)`,
    [userId, id, JSON.stringify({
      product_id: data.product_id,
      partner_id: data.partner_id
    }), workspace]
  );

  return id;
};

export const addLine = (data, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const dup = await client.query(
    `SELECT 1
     FROM partner_inventory
     WHERE product_id = $1
       AND partner_id = $2
       AND workspace = $3`,
    [data.product_id, data.partner_id, workspace]
  );

  if (dup.rows[0]) {
    throw ApiError.conflict(
      'This partner already has a stock record for this product in this workspace'
    );
  }

  const id = await createLine(
    client,
    data,
    user.id,
    workspace
  );

  return { id };
});

export const updateLine = (id, data, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  if (workspace === 'shop' && data.godown_locations?.length) {
    throw ApiError.badRequest('Godown locations cannot be updated in Shop workspace');
  }

  const fields = pick(data, [
    'part2', 'rate', 'cost', 'shop_location',
    'vendor_id', 'min_stock', 'is_active'
  ]);

  if (workspace === 'godown') {
    delete fields.shop_location;
  }

  // If vendor is being changed, verify its workspace first.
  if (Object.prototype.hasOwnProperty.call(fields, 'vendor_id') && fields.vendor_id) {
    const vendor = await client.query(
      `SELECT 1 FROM vendors
       WHERE id = $1 AND workspace = $2`,
      [fields.vendor_id, workspace]
    );

    if (!vendor.rowCount) {
      throw ApiError.badRequest('Vendor does not belong to this workspace');
    }
  }

  if (Object.keys(fields).length) {
    const { sql, params } = buildSet(fields, 3);

    const r = await client.query(
      `UPDATE partner_inventory
       SET ${sql}
       WHERE id = $1 AND workspace = $2`,
      [id, workspace, ...params]
    );

    if (!r.rowCount) {
      throw ApiError.notFound('Inventory record not found');
    }
  } else {
    const r = await client.query(
      `SELECT 1 FROM partner_inventory
       WHERE id = $1 AND workspace = $2`,
      [id, workspace]
    );

    if (!r.rowCount) {
      throw ApiError.notFound('Inventory record not found');
    }
  }

  for (const g of data.godown_locations || []) {
    const godown = await client.query(
      `SELECT 1 FROM godowns
       WHERE id = $1 AND workspace = $2 AND is_active = true`,
      [g.godown_id, workspace]
    );

    if (!godown.rowCount) {
      throw ApiError.badRequest('Godown does not belong to this workspace');
    }

    await setGodownLocation(
      client,
      id,
      g.godown_id,
      g.location,
      workspace
    );
  }

  await client.query(
    `INSERT INTO audit_logs(user_id, action, entity, entity_id, details, workspace)
     VALUES ($1, 'inventory.update', 'partner_inventory', $2, $3, $4)`,
    [user.id, id, JSON.stringify(fields), workspace]
  );

  return { id };
});

/** Delete only when there is no stock and no history; otherwise archive. */
export const deleteLine = (id, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const { rows } = await client.query(
    `SELECT *
     FROM v_inventory
     WHERE inventory_id = $1
       AND workspace = $2`,
    [id, workspace]
  );

  if (!rows[0]) {
    throw ApiError.notFound('Inventory record not found');
  }

  if (rows[0].total_qty > 0) {
    throw ApiError.conflict(
      `Cannot remove: ${rows[0].total_qty} units are still in stock. Sell or adjust the stock to zero first.`
    );
  }

  const refs = await client.query(
    `SELECT
       (SELECT COUNT(*) FROM sale_items
        WHERE partner_inventory_id = $1 AND workspace = $2)::int AS sales,
       (SELECT COUNT(*) FROM stock_movements
        WHERE partner_inventory_id = $1 AND workspace = $2)::int AS moves`,
    [id, workspace]
  );

  if (refs.rows[0].sales > 0 || refs.rows[0].moves > 0) {
    await client.query(
      `UPDATE partner_inventory
       SET is_active = false
       WHERE id = $1 AND workspace = $2`,
      [id, workspace]
    );

    await client.query(
      `INSERT INTO audit_logs(user_id, action, entity, entity_id, workspace)
       VALUES ($1, 'inventory.archive', 'partner_inventory', $2, $3)`,
      [user.id, id, workspace]
    );

    return {
      archived: true,
      message: 'This record has sales or stock history, so it was archived instead of deleted.'
    };
  }

  await client.query(
    `DELETE FROM godown_inventory
     WHERE partner_inventory_id = $1 AND workspace = $2`,
    [id, workspace]
  );

  await client.query(
    `DELETE FROM partner_inventory
     WHERE id = $1 AND workspace = $2`,
    [id, workspace]
  );

  await client.query(
    `INSERT INTO audit_logs(user_id, action, entity, entity_id, workspace)
     VALUES ($1, 'inventory.delete', 'partner_inventory', $2, $3)`,
    [user.id, id, workspace]
  );

  return { deleted: true };
});

export const adjust = (data, user) => withTransaction(async (client) => {
  const workspace = user.workspace;

  if (!workspace) {
    throw ApiError.badRequest('User workspace is missing');
  }

  const inventory = await client.query(
    `SELECT id
     FROM partner_inventory
     WHERE id = $1 AND workspace = $2`,
    [data.partner_inventory_id, workspace]
  );

  if (!inventory.rowCount) {
    throw ApiError.notFound('Inventory record not found in this workspace');
  }

  const delta = data.movement_type === 'stock_in'
    ? Math.abs(data.quantity)
    : data.movement_type === 'stock_out'
      ? -Math.abs(data.quantity)
      : data.quantity;

  const r = await client.query(
    'SELECT adjust_stock($1) AS r',
    [JSON.stringify({
      partner_inventory_id: data.partner_inventory_id,
      location: data.location,
      godown_id: data.godown_id,
      delta,
      movement_type: data.movement_type,
      vendor_id: data.vendor_id,
      cost: data.cost,
      note: data.note,
      user_id: user.id
    })]
  );

  return r.rows[0].r;
});

export const listMovements = async (f = {}, workspace) => {
  const w = new Where();

  w.add('m.workspace = ?', workspace);
  w.add('pr.workspace = ?', workspace);
  w.add('pa.workspace = ?', workspace);

  if (f.inventoryId) w.add('m.partner_inventory_id = ?', f.inventoryId);
  if (f.partnerId) w.add('m.partner_id = ?', f.partnerId);
  if (f.productId) w.add('m.product_id = ?', f.productId);
  if (f.location) w.add('m.location_type = ?', f.location);
  if (f.type) w.add('m.movement_type = ?', f.type);

  if (f.from) {
    w.add("(m.created_at at time zone 'Asia/Karachi')::date >= ?", f.from);
  }

  if (f.to) {
    w.add("(m.created_at at time zone 'Asia/Karachi')::date <= ?", f.to);
  }

  if (f.q) {
    w.add(
      '(pr.item_code ilike ? or pr.gen_number ilike ?)',
      contains(f.q),
      contains(f.q)
    );
  }

  const { page, limit, offset } = parsePage(f, { defaultLimit: 25 });
  const params = [...w.params, limit, offset];

  const { rows } = await query(
    `SELECT
       m.id, m.created_at, m.movement_type, m.location_type,
       m.quantity, m.balance_after, m.note,
       m.reference_type, m.reference_id,
       pr.item_code, pr.description, pr.brand, pr.type,
       pa.name AS partner_name,
       g.name AS godown_name,
       v.name AS vendor_name,
       s.invoice_no,
       count(*) OVER() AS _total
     FROM stock_movements m
     JOIN products pr
       ON pr.id = m.product_id
       AND pr.workspace = m.workspace
     JOIN partners pa
       ON pa.id = m.partner_id
       AND pa.workspace = m.workspace
     LEFT JOIN godowns g
       ON g.id = m.godown_id
       AND g.workspace = m.workspace
     LEFT JOIN vendors v
       ON v.id = m.vendor_id
       AND v.workspace = m.workspace
     LEFT JOIN sales s
       ON m.reference_type = 'sale'
       AND s.id = m.reference_id
       AND s.workspace = m.workspace
     ${w.clause}
     ORDER BY m.id DESC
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
