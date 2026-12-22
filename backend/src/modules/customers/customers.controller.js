
import * as svc from './customers.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) => {
  const r = await svc.listCustomers(req.validatedQuery, req.user.workspace);
  ok(res, r.items, pageMeta(r, r.total));
};

export const get = async (req, res) =>
  ok(res, await svc.getCustomer(req.params.id, req.user.workspace));

export const create = async (req, res) =>
  created(res, await svc.createCustomer(req.body, req.user.workspace));

export const update = async (req, res) =>
  ok(res, await svc.updateCustomer(req.params.id, req.body, req.user.workspace));
