
import * as svc from './expenses.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) => {
  const r = await svc.listExpenses(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, {
    ...pageMeta(r, r.total),
    sum: r.sum,
  });
};

export const create = async (req, res) =>
  created(res, await svc.createExpense(req.body, req.user));

export const update = async (req, res) =>
  ok(
    res,
    await svc.updateExpense(req.params.id, req.body, req.user)
  );

export const remove = async (req, res) =>
  ok(res, await svc.deleteExpense(req.params.id, req.user));

export const summary = async (req, res) =>
  ok(
    res,
    await svc.summary(req.validatedQuery, req.user.workspace)
  );

export const categories = async (req, res) =>
  ok(res, await svc.listCategories(req.user.workspace));

export const createCategory = async (req, res) =>
  created(
    res,
    await svc.createCategory(req.body, req.user.workspace)
  );

export const updateCategory = async (req, res) =>
  ok(
    res,
    await svc.updateCategory(
      req.params.id,
      req.body,
      req.user.workspace
    )
  );