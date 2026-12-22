
import * as svc from './settings.service.js';
import { ok, pageMeta } from '../../utils/http.js';

export const get = async (req, res) =>
  ok(res, await svc.getSettings(req.user.workspace));

export const update = async (req, res) =>
  ok(
    res,
    await svc.updateSettings(req.body, req.user.workspace)
  );

export const audit = async (req, res) => {
  const r = await svc.auditLogs(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, pageMeta(r, r.total));
};
