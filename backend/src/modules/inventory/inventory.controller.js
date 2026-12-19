import * as svc from './inventory.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

const paged = (res, r) => ok(res, r.items, pageMeta(r, r.total));
export const list = async (req, res) => paged(res, await svc.searchInventory(req.validatedQuery));
export const byPartner = async (req, res) => {
  const q = { ...req.validatedQuery, partnerId: req.params.partnerId };
  const [list, summary] = await Promise.all([svc.searchInventory(q), svc.summary(req.params.partnerId)]);
  ok(res, list.items, { ...pageMeta(list, list.total), summary });
};
export const summary = async (req, res) => ok(res, await svc.summary());
export const get = async (req, res) => ok(res, await svc.getLine(req.params.id));
export const add = async (req, res) => created(res, await svc.addLine(req.body, req.user));
export const update = async (req, res) => ok(res, await svc.updateLine(req.params.id, req.body, req.user));
export const remove = async (req, res) => ok(res, await svc.deleteLine(req.params.id, req.user));
export const adjust = async (req, res) => ok(res, await svc.adjust(req.body, req.user));
export const movements = async (req, res) => paged(res, await svc.listMovements(req.validatedQuery));
export const filters = async (req, res) => ok(res, await svc.filterOptions());
