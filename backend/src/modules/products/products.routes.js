import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import { idParam } from '../../validators/common.js';
import { listQuery } from '../inventory/inventory.validator.js';
import * as c from './products.controller.js';
import * as v from './products.validator.js';

const r = Router();
r.get('/', validate({ query: listQuery }), asyncHandler(c.list));
r.get('/search', validate({ query: listQuery }), asyncHandler(c.list));
r.get('/suggest', validate({ query: v.suggestQuery }), asyncHandler(c.suggest));
r.post('/', validate({ body: v.createBody }), asyncHandler(c.create));
r.get('/:id', validate({ params: idParam }), asyncHandler(c.get));
r.put('/:id', validate({ params: idParam, body: v.updateBody }), asyncHandler(c.update));
r.delete('/:id', validate({ params: idParam }), asyncHandler(c.remove));
export default r;
