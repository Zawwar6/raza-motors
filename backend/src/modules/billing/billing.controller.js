
import * as billing from './billing.service.js';
import * as sales from '../sales/sales.service.js';
import * as inventory from '../inventory/inventory.service.js';
import { ok, pageMeta } from '../../utils/http.js';
import { query } from '../../config/database.js';

export const create = async (req, res) => {
  const r = req.body.invoice_type === 'retailer'
    ? await billing.createRetailerInvoice(req.body, req.user)
    : await sales.createSale(req.body, req.user);

  res.status(r.duplicate ? 200 : 201).json({
    success: true,
    data: r,
  });
};

export const invoices = async (req, res) => {
  const r = await billing.listInvoices(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, {
    ...pageMeta(r, r.total),
    totals: r.totals,
  });
};

export const invoice = async (req, res) =>
  ok(
    res,
    await billing.getInvoice(req.params.id, req.user.workspace)
  );

export const update = async (req, res) =>
  ok(
    res,
    await billing.updateRetailerInvoice(
      req.params.id,
      req.body,
      req.user
    )
  );

export const cancelInvoice = async (req, res) => {
  const retailer = await query(
    `select 1
     from retailer_invoices
     where id = $1 and workspace = $2`,
    [req.params.id, req.user.workspace]
  );

  const result = retailer.rows.length
    ? await billing.cancelRetailerInvoice(
        req.params.id,
        req.body,
        req.user
      )
    : await sales.cancelSale(
        req.params.id,
        req.body,
        req.user
      );

  ok(res, result);
};

export const pdf = async (req, res) => {
  const { buffer, invoiceNo } = await billing.getInvoicePdf(
    req.params.id,
    req.user.workspace
  );

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${invoiceNo}.pdf"`
  );

  res.send(buffer);
};

/** Product lookup for the invoice screen: matching variations with workspace-specific stock. */
export const stockOptions = async (req, res) => {
  const workspace = req.user.workspace;

  const r = await inventory.searchInventory(
    {
      ...req.validatedQuery,
      inStock: true,
      limit: req.validatedQuery.limit || 30,
    },
    workspace
  );

  const ids = r.items.map((i) => i.inventory_id);

  const g = ids.length
    ? (
        await query(
          `select
             gi.partner_inventory_id,
             gi.godown_id,
             g.name as godown_name,
             gi.quantity,
             gi.location
           from godown_inventory gi
           join godowns g
             on g.id = gi.godown_id
            and g.workspace = gi.workspace
           where gi.partner_inventory_id = any($1)
             and gi.workspace = $2
             and gi.quantity > 0`,
          [ids, workspace]
        )
      ).rows
    : [];

  ok(
    res,
    r.items.map((i) => ({
      ...i,
      godown_buckets: g.filter(
        (x) => x.partner_inventory_id === i.inventory_id
      ),
    })),
    pageMeta(r, r.total)
  );
};
