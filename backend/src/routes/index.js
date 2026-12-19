import { Router } from 'express';
import { privateAuthRoutes } from '../modules/auth/auth.routes.js';
import products from '../modules/products/products.routes.js';
import inventory from '../modules/inventory/inventory.routes.js';
import partners from '../modules/partners/partners.routes.js';
import godowns from '../modules/godowns/godowns.routes.js';
import sales from '../modules/sales/sales.routes.js';
import billing from '../modules/billing/billing.routes.js';
import customers from '../modules/customers/customers.routes.js';
import vendors from '../modules/vendors/vendors.routes.js';
import expenses from '../modules/expenses/expenses.routes.js';
import reports from '../modules/reports/reports.routes.js';
import excel from '../modules/excel-import/excel.routes.js';
import settings from '../modules/settings/settings.routes.js';

/** All routes below require a signed-in, active user (see createRequireAuth). */
export const createApiRouter = () => {
  const r = Router();
  r.use('/auth', privateAuthRoutes);
  r.use('/products', products);
  r.use('/inventory', inventory);
  r.use('/partners', partners);
  r.use('/godowns', godowns);
  r.use('/sales', sales);
  r.use('/billing', billing);
  r.use('/customers', customers);
  r.use('/vendors', vendors);
  r.use('/expenses', expenses);
  r.use('/reports', reports);
  r.use('/excel', excel);
  r.use('/settings', settings);
  return r;
};
