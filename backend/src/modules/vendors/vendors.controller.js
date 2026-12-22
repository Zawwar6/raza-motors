
import * as svc from './vendors.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) => {
  const r = await svc.listVendors(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, pageMeta(r, r.total));
};

export const get = async (req, res) =>
  ok(
    res,
    await svc.getVendor(
      req.params.id,
      req.user.workspace
    )
  );

export const create = async (req, res) =>
  created(
    res,
    await svc.createVendor(
      req.body,
      req.user.workspace
    )
  );

export const update = async (req, res) =>
  ok(
    res,
    await svc.updateVendor(
      req.params.id,
      req.body,
      req.user.workspace
    )
  );

export const remove = async (req, res) =>
  ok(
    res,
    await svc.deleteVendor(
      req.params.id,
      req.user.workspace
    )
  );
