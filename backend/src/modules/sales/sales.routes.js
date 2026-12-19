import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import { idParam } from '../../validators/common.js';
import * as c from './sales.controller.js';
import * as v from './sales.validator.js';

const r = Router();
r.get('/', validate({ query: v.listQuery }), asyncHandler(c.list));
r.post('/', validate({ body: v.createBody }), asyncHandler(c.create));
r.get('/:id', validate({ params: idParam }), asyncHandler(c.get));
r.post('/:id/cancel', validate({ params: idParam, body: v.cancelBody }), asyncHandler(c.cancel));
r.post('/:id/payments', validate({ params: idParam, body: v.paymentBody }), asyncHandler(c.addPayment));
export default r;
