import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import { idParam, pageQuery, rangeQuery, dateStr } from '../../validators/common.js';
import * as c from './partners.controller.js';
import * as v from './partners.validator.js';

const r = Router();
r.get('/', asyncHandler(c.list));
r.post('/', validate({ body: v.partnerBody }), asyncHandler(c.create));
r.put('/:id', validate({ params: idParam, body: v.partnerUpdate }), asyncHandler(c.update));
r.get('/:id/summary', validate({ params: idParam, query: z.object(rangeQuery) }), asyncHandler(c.summary));
r.get('/:id/sales', validate({ params: idParam, query: z.object({ from: dateStr.optional(), to: dateStr.optional(), ...pageQuery }) }), asyncHandler(c.sales));
export default r;
