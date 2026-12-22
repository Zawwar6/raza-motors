
import * as svc from './products.service.js';
import * as inv from '../inventory/inventory.service.js';
import { ok, created, pageMeta } from '../../utils/http.js';

export const list = async (req, res) => {
  const r = await inv.searchInventory(
    req.validatedQuery,
    req.user.workspace
  );

  ok(res, r.items, pageMeta(r, r.total));
};

export const suggest = async (req, res) =>
  ok(
    res,
    await inv.suggest(
      req.validatedQuery.q,
      req.user.workspace
    )
  );

export const get = async (req, res) =>
  ok(
    res,
    await svc.getProduct(
      req.params.id,
      req.user.workspace
    )
  );

export const create = async (req, res) =>
  created(
    res,
    await svc.createProduct(req.body, req.user)
  );

export const update = async (req, res) =>
  ok(
    res,
    await svc.updateProduct(
      req.params.id,
      req.body,
      req.user
    )
  );

export const remove = async (req, res) =>
  ok(
    res,
    await svc.deleteProduct(
      req.params.id,
      req.user
    )
  );
