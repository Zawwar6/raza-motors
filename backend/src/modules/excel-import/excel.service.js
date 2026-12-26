
import * as XLSX from 'xlsx';
import { query, withTransaction } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { parsePage } from '../../utils/http.js';
import {
  findOrCreateProduct,
  createLine,
  setGodownLocation,
  defaultGodownId,
} from '../inventory/inventory.service.js';
import {
  readWorkbook,
  cleanRow,
  identityKey,
  isBlankRow,
  cellsByMapping,
  detectMapping,
  FIELDS,
} from './excel.rows.js';
import { TEMPLATE_HEADERS } from './excel.fields.js';

const validWorkspace = (workspace) => {
  if (!['shop', 'godown'].includes(workspace)) {
    throw ApiError.badRequest('Invalid workspace');
  }
};

const loadPartners = async (db = { query }, workspace) => {
  validWorkspace(workspace);

  return new Map(
    (
      await db.query(
        `select id, name
         from partners
         where is_active = true
           and workspace = $1`,
        [workspace]
      )
    ).rows.map((p) => [
      p.name.trim().toLowerCase(),
      p.id,
    ])
  );
};

/** Classify rows: invalid / new / duplicate in database / repeated inside file. */
const analyzeRows = async (parsed, workspace) => {
  validWorkspace(workspace);

  const codes = [
    ...new Set(
      parsed
        .map((p) => p.data.item_code)
        .filter(Boolean)
        .map((c) => c.toLowerCase())
    ),
  ];

  const existing = new Map();

  if (codes.length) {
    const { rows } = await query(
      `select
         lower(btrim(item_code)) a,
         lower(btrim(partner_name)) b,
         lower(btrim(coalesce(brand, ''))) c,
         lower(btrim(coalesce(type, ''))) d,
         lower(btrim(coalesce(gen_number, ''))) e,
         shop_qty,
         godown_qty,
         rate,
         cost
       from v_inventory
       where lower(btrim(item_code)) = any($1)
         and workspace = $2`,
      [codes, workspace]
    );

    rows.forEach((x) =>
      existing.set(
        [x.a, x.b, x.c, x.d, x.e].join('|'),
        x
      )
    );
  }

  const seen = new Map();

  for (const p of parsed) {
    const key = identityKey(p.data);

    p.status = 'new';
    delete p.existing;
    delete p.duplicateOfRow;

    if (p.errors.length) {
      p.status = 'invalid';
    } else {
      if (existing.has(key)) {
        p.status = 'duplicate_db';
        p.existing = existing.get(key);
      }

      if (seen.has(key)) {
        p.status =
          p.status === 'duplicate_db'
            ? 'duplicate_db'
            : 'duplicate_file';

        p.duplicateOfRow = seen.get(key);
      } else {
        seen.set(key, p.rowNumber);
      }
    }
  }

  const count = (status) =>
    parsed.filter((p) => p.status === status).length;

  return {
    total: parsed.length,
    new: count('new'),
    duplicateDb: count('duplicate_db'),
    duplicateFile: count('duplicate_file'),
    invalid: count('invalid'),
    withWarnings: parsed.filter(
      (p) => p.warnings.length && !p.errors.length
    ).length,
  };
};

/** Parse the upload and validate every row. Nothing is written. */
export const preview = async (
  buffer,
  fileName,
  mappingOverride,
  workspace
) => {
  validWorkspace(workspace);

  const wb = readWorkbook(buffer);

  if (!wb) {
    throw ApiError.badRequest(
      'This file could not be read as an Excel workbook'
    );
  }

  if (!wb.headers.length) {
    throw ApiError.badRequest('The first sheet is empty');
  }

  const mapping = mappingOverride || detectMapping(wb.headers);

  const unmapped = FIELDS
    .filter(
      (f) =>
        f.required &&
        (mapping[f.key] === null ||
          mapping[f.key] === undefined)
    )
    .map((f) => f.label);

  const partnersByName = await loadPartners(
    { query },
    workspace
  );

  const parsed = [];

  for (const r of wb.rows) {
    if (isBlankRow(r.cells)) continue;

    const { data, errors, warnings } = cleanRow(
      cellsByMapping(r.cells, mapping),
      { partnersByName }
    );

    parsed.push({
      rowNumber: r.rowNumber,
      raw: Object.fromEntries(
        wb.headers
          .map((h, i) => [
            h || `Column ${i + 1}`,
            r.cells[i] ?? null,
          ])
          .filter(([, v]) => v !== null)
      ),
      data,
      errors,
      warnings,
    });
  }

  const summary = await analyzeRows(parsed, workspace);

  return {
    fileName,
    sheetName: wb.sheetName,
    headers: wb.headers,
    mapping,
    unmappedRequired: unmapped,
    fields: FIELDS.map(({ key, label, required }) => ({
      key,
      label,
      required: !!required,
    })),
    rows: parsed,
    summary,
  };
};

/** Re-validate corrected rows without requiring the original file. */
export const validateRows = async (rows, workspace) => {
  validWorkspace(workspace);

  const partnersByName = await loadPartners(
    { query },
    workspace
  );

  const parsed = rows.map((r) => {
    const { data, errors, warnings } = cleanRow(
      r.data || {},
      { partnersByName }
    );

    return {
      rowNumber: r.rowNumber,
      raw: r.raw || {},
      data,
      errors,
      warnings,
    };
  });

  const summary = await analyzeRows(parsed, workspace);

  return { rows: parsed, summary };
};

const lookupLine = async (
  client,
  d,
  partnerId,
  godownId,
  workspace
) => {
  const result = await client.query(
    `select
       pi.id as inventory_id,
       pr.id as product_id,
       pi.quantity as shop_qty,
       coalesce(gi.quantity, 0) as godown_qty
     from products pr
     join partner_inventory pi
       on pi.product_id = pr.id
      and pi.partner_id = $5
      and pi.workspace = $7
     left join godown_inventory gi
       on gi.partner_inventory_id = pi.id
      and gi.godown_id = $6
      and gi.workspace = $7
     where pr.workspace = $7
       and lower(btrim(pr.item_code)) = lower(btrim($1))
       and lower(btrim(coalesce(pr.brand, ''))) = lower(btrim($2))
       and lower(btrim(coalesce(pr.type, ''))) = lower(btrim($3))
       and lower(btrim(coalesce(pr.gen_number, ''))) = lower(btrim($4))`,
    [
      d.item_code,
      d.brand || '',
      d.type || '',
      d.gen_number || '',
      partnerId,
      godownId,
      workspace,
    ]
  );

  return result.rows[0];
};

const move = (
  client,
  inv,
  location,
  godownId,
  delta,
  vendorId,
  note,
  userId
) =>
  delta === 0
    ? null
    : client.query(
        'select adjust_stock($1)',
        [
          JSON.stringify({
            partner_inventory_id: inv,
            location,
            godown_id: godownId,
            delta,
            movement_type: 'import',
            vendor_id: vendorId,
            note,
            user_id: userId,
          }),
        ]
      );

/** Import rows. Each row uses its own savepoint. */
export const importRows = async (
  { fileName, strategy, mapping, rows },
  user
) => {
  const workspace = user?.workspace;
  validWorkspace(workspace);

  return withTransaction(async (client) => {
    await client.query(
      'select pg_advisory_xact_lock(hashtext($1)::bigint)',
      [`raza-excel-import:${workspace}`]
    );

    const partners = await loadPartners(client, workspace);

    // Both workspaces use their own active Godown.
    const godownId = await defaultGodownId(client, workspace);

    const hasGodownData = rows.some(
      (r) =>
        !r.skip &&
        (
          Number(r.data?.godown_qty || 0) > 0 ||
          Boolean(r.data?.godown_location)
        )
    );

    if (hasGodownData && !godownId) {
      throw ApiError.badRequest(
        'Create an active Godown before importing Godown stock'
      );
    }

    const vendorCache = new Map();

    const vendorId = async (name) => {
      if (!name) return null;

      const k = name.trim().toLowerCase();

      if (vendorCache.has(k)) {
        return vendorCache.get(k);
      }

      let r = await client.query(
        `select id
         from vendors
         where lower(btrim(name)) = lower(btrim($1))
           and workspace = $2`,
        [name, workspace]
      );

      if (!r.rows[0]) {
        r = await client.query(
          `insert into vendors(name, workspace)
           values ($1, $2)
           returning id`,
          [name, workspace]
        );
      }

      vendorCache.set(k, r.rows[0].id);

      return r.rows[0].id;
    };

    const imp = (
      await client.query(
        `insert into excel_imports(
           file_name,
           duplicate_strategy,
           total_rows,
           mapping,
           original_rows,
           imported_by,
           imported_by_name,
           workspace
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         returning id`,
        [
          fileName,
          strategy,
          rows.length,
          JSON.stringify(mapping ?? null),
          JSON.stringify(
            rows.map((r) => ({
              row: r.rowNumber,
              ...r.raw,
            }))
          ),
          user.id,
          user.fullName || user.email,
          workspace,
        ]
      )
    ).rows[0].id;

    let success = 0;
    let failed = 0;
    let skipped = 0;
    let created = 0;
    let updated = 0;

    const errors = [];

    const fail = async (r, message) => {
      failed += 1;

      errors.push({
        rowNumber: r.rowNumber,
        message,
      });

      await client.query(
        `insert into excel_import_errors(
           import_id, row_number, message, row_data, workspace
         )
         values ($1, $2, $3, $4, $5)`,
        [
          imp,
          r.rowNumber,
          message,
          JSON.stringify(r.raw ?? r.data ?? {}),
          workspace,
        ]
      );
    };

    for (const r of rows) {
      if (r.skip) {
        skipped += 1;
        continue;
      }

      const {
        data: d,
        errors: rowErrors,
      } = cleanRow(r.data || {}, {
        partnersByName: partners,
      });

      if (rowErrors.length) {
        await fail(r, rowErrors.join('; '));
        continue;
      }

      await client.query('savepoint row_sp');

      let vId;

      try {
        vId = await vendorId(d.vendor);
      } catch (err) {
        console.error('[Excel import vendor error]', err);

        await client.query('rollback to savepoint row_sp');
        await client.query('release savepoint row_sp');

        await fail(r, err.message);
        continue;
      }

      try {
        const partnerId = partners.get(
          d.partner.toLowerCase()
        );

        if (!partnerId) {
          throw new Error(
            'Partner does not belong to this workspace'
          );
        }

        const line = await lookupLine(
          client,
          d,
          partnerId,
          godownId,
          workspace
        );

        if (line) {
          if (strategy === 'skip') {
            skipped += 1;

            await client.query(
              'release savepoint row_sp'
            );

            continue;
          }

          await client.query(
            `update products
             set description = coalesce($2, description),
                 size_id = coalesce($3, size_id),
                 size_od = coalesce($4, size_od),
                 size_wt = coalesce($5, size_wt),
                 size_th = coalesce($6, size_th)
             where id = $1
               and workspace = $7`,
            [
              line.product_id,
              d.description,
              d.size_id,
              d.size_od,
              d.size_wt,
              d.size_th,
              workspace,
            ]
          );

          await client.query(
            `update partner_inventory
             set part2 = coalesce($2, part2),
                 rate = coalesce($3, rate),
                 cost = coalesce($4, cost),
                 shop_location = case
                   when $7 = 'shop'
                   then coalesce($5, shop_location)
                   else shop_location
                 end,
                 vendor_id = coalesce($6, vendor_id)
             where id = $1
               and workspace = $7`,
            [
              line.inventory_id,
              d.part2,
              d.rate,
              d.cost,
              d.shop_location,
              vId,
              workspace,
            ]
          );

          const note =
            `Excel import (${fileName}): ` +
            (strategy === 'add'
              ? 'added to existing stock'
              : 'set existing stock');

          // Shop Counter stock.
          if (workspace === 'shop' && d.quantity !== null) {
            await move(
              client,
              line.inventory_id,
              'shop',
              null,
              strategy === 'add'
                ? d.quantity
                : d.quantity - line.shop_qty,
              vId,
              note,
              user.id
            );
          }

          // Internal Godown stock for the current workspace.
          if (d.godown_qty !== null && godownId) {
            await move(
              client,
              line.inventory_id,
              'godown',
              godownId,
              strategy === 'add'
                ? d.godown_qty
                : d.godown_qty - line.godown_qty,
              vId,
              note,
              user.id
            );
          }

          // Godown location.
          if (d.godown_location && godownId) {
            await setGodownLocation(
              client,
              line.inventory_id,
              godownId,
              d.godown_location,
              workspace
            );
          }

          updated += 1;
        } else {
          const { product } = await findOrCreateProduct(
            client,
            d,
            workspace
          );

          await createLine(
            client,
            {
              product_id: product.id,
              partner_id: partnerId,
              part2: d.part2,
              rate: d.rate ?? 0,
              cost: d.cost ?? 0,
              shop_location:
                workspace === 'shop'
                  ? d.shop_location
                  : null,
              vendor_id: vId,
              shop_qty:
                workspace === 'shop'
                  ? d.quantity ?? 0
                  : 0,
              godown_qty: d.godown_qty ?? 0,
              godown_id: godownId,
              godown_location: d.godown_location,
            },
            user.id,
            workspace,
            {
              type: 'import',
              note: `Excel import (${fileName})`,
            }
          );

          created += 1;
        }

        await client.query('release savepoint row_sp');
        success += 1;
      } catch (err) {
        console.error('[Excel import row error]', err);

        await client.query(
          'rollback to savepoint row_sp'
        );

        await client.query(
          'release savepoint row_sp'
        );

        await fail(r, err.message);
      }
    }

    await client.query(
      `update excel_imports
       set success_rows = $3,
           failed_rows = $4,
           skipped_rows = $5
       where id = $1
         and workspace = $2`,
      [imp, workspace, success, failed, skipped]
    );

    await client.query(
      `insert into audit_logs(
         user_id, action, entity, entity_id, details, workspace
       )
       values (
         $1, 'excel.import', 'excel_imports', $2, $3, $4
       )`,
      [
        user.id,
        imp,
        JSON.stringify({
          fileName,
          strategy,
          success,
          failed,
          skipped,
          created,
          updated,
        }),
        workspace,
      ]
    );

    return {
      importId: imp,
      fileName,
      total: rows.length,
      success,
      created,
      updated,
      failed,
      skipped,
      errors,
    };
  });
};

export const history = async (f = {}, workspace) => {
  validWorkspace(workspace);

  const { page, limit, offset } = parsePage(f, {
    defaultLimit: 20,
  });

  const { rows } = await query(
    `select
       id,
       file_name,
       duplicate_strategy,
       total_rows,
       success_rows,
       failed_rows,
       skipped_rows,
       imported_by_name,
       created_at,
       count(*) over() as _total
     from excel_imports
     where workspace = $1
     order by created_at desc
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

export const historyDetail = async (id, workspace) => {
  validWorkspace(workspace);

  const imp = (
    await query(
      `select
         id,
         file_name,
         duplicate_strategy,
         total_rows,
         success_rows,
         failed_rows,
         skipped_rows,
         mapping,
         imported_by_name,
         created_at
       from excel_imports
       where id = $1 and workspace = $2`,
      [id, workspace]
    )
  ).rows[0];

  if (!imp) {
    throw ApiError.notFound('Import not found');
  }

  const errors = (
    await query(
      `select row_number, message, row_data
       from excel_import_errors
       where import_id = $1 and workspace = $2
       order by row_number`,
      [id, workspace]
    )
  ).rows;

  return {
    ...imp,
    errors,
  };
};

/** Download the untouched uploaded rows as a spreadsheet. */
export const originalAsXlsx = async (id, workspace) => {
  validWorkspace(workspace);

  const r = (
    await query(
      `select file_name, original_rows
       from excel_imports
       where id = $1 and workspace = $2`,
      [id, workspace]
    )
  ).rows[0];

  if (!r) {
    throw ApiError.notFound('Import not found');
  }

  const ws = XLSX.utils.json_to_sheet(
    r.original_rows || []
  );

  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    ws,
    'Original rows'
  );

  return {
    buffer: XLSX.write(wb, {
      type: 'buffer',
      bookType: 'xlsx',
    }),
    fileName: r.file_name,
  };
};

export const templateXlsx = () => {
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADERS,
  ]);

  ws['!cols'] = TEMPLATE_HEADERS.map((h) => ({
    wch: Math.max(10, h.length + 2),
  }));

  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    ws,
    'Inventory'
  );

  return XLSX.write(wb, {
    type: 'buffer',
    bookType: 'xlsx',
  });
};
