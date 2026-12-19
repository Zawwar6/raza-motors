import * as svc from './settings.service.js';
import { ok, pageMeta } from '../../utils/http.js';
export const get = async (req, res) => ok(res, await svc.getSettings());
export const update = async (req, res) => ok(res, await svc.updateSettings(req.body));
export const audit = async (req, res) => { const r = await svc.auditLogs(req.validatedQuery); ok(res, r.items, pageMeta(r, r.total)); };
