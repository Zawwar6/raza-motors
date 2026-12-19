import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import { idParam } from '../../validators/common.js';
import * as c from './godowns.controller.js';
import * as v from './godowns.validator.js';

const r = Router();
r.get('/', asyncHandler(c.list));
r.post('/', validate({ body: v.godownBody }), asyncHandler(c.create));
r.get('/inventory', validate({ query: v.inventoryQuery }), asyncHandler(c.inventory));
r.post('/transfer', validate({ body: v.transferBody }), asyncHandler(c.transfer));
r.put('/:id', validate({ params: idParam, body: v.godownUpdate }), asyncHandler(c.update));
export default r;
