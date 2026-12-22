
import * as svc from './partners.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';
import { resolveRange } from '../../utils/dates.js';

export const list = async (req, res) =>
  ok(res, await svc.listPartners(req.user.workspace));

export const create = async (req, res) =>
  created(
    res,
    await svc.createPartner(req.body, req.user.workspace)
  );

export const update = async (req, res) =>
  ok(
    res,
    await svc.updatePartner(
      req.params.id,
      req.body,
      req.user.workspace
    )
  );

export const summary = async (req, res) => {
  const q = req.validatedQuery;
  const range = q.range || q.from ? resolveRange(q) : {};

  ok(
    res,
    await svc.partnerSummary(
      req.params.id,
      range,
      req.user.workspace
    )
  );
};

export const sales = async (req, res) => {
  const r = await svc.partnerSales(
    req.params.id,
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, pageMeta(r, r.total));
};
