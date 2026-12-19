import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import { idParam } from '../../validators/common.js';
import { cancelBody, invoiceCreateBody, listQuery, retailerUpdateBody } from '../sales/sales.validator.js';
import { listQuery as inventoryQuery } from '../inventory/inventory.validator.js';
import * as c from './billing.controller.js';

const r = Router();
r.post('/create', validate({ body: invoiceCreateBody }), asyncHandler(c.create));
r.get('/stock-options', validate({ query: inventoryQuery }), asyncHandler(c.stockOptions));
r.get('/invoices', validate({ query: listQuery }), asyncHandler(c.invoices));
r.get('/invoices/:id', validate({ params: idParam }), asyncHandler(c.invoice));
r.put('/invoices/:id', validate({ params: idParam, body: retailerUpdateBody }), asyncHandler(c.update));
r.post('/invoices/:id/cancel', validate({ params: idParam, body: cancelBody }), asyncHandler(c.cancelInvoice));
r.get('/invoices/:id/pdf', validate({ params: idParam }), asyncHandler(c.pdf));
export default r;
