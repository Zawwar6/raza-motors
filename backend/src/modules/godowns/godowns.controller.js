import * as svc from './godowns.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) =>
  ok(res, await svc.listGodowns(req.user.workspace));

export const create = async (req, res) =>
  created(res, await svc.createGodown(req.body, req.user.workspace));

export const update = async (req, res) =>
  ok(res, await svc.updateGodown(req.params.id, req.body, req.user.workspace));

export const inventory = async (req, res) => {
  const r = await svc.godownInventory(req.validatedQuery, req.user.workspace);
  ok(res, r.items, pageMeta(r, r.total));
};

export const transfer = async (req, res) =>
  ok(res, await svc.transfer(req.body, req.user));