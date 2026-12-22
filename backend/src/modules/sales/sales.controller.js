
import * as svc from './sales.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) => {
  const r = await svc.listSales(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, {
    ...pageMeta(r, r.total),
    totals: r.totals,
  });
};

export const get = async (req, res) =>
  ok(res, await svc.getSale(req.params.id, req.user.workspace));

export const create = async (req, res) => {
  const r = await svc.createSale(req.body, req.user);

  // A repeated submission returns the original invoice (200).
  res.status(r.duplicate ? 200 : 201).json({
    success: true,
    data: r,
  });
};

export const cancel = async (req, res) =>
  ok(res, await svc.cancelSale(req.params.id, req.body, req.user));

export const addPayment = async (req, res) =>
  created(res, await svc.addPayment(req.params.id, req.body, req.user));
