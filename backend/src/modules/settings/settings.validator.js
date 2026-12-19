import { z } from 'zod';
import { optText, reqText, pageQuery } from '../../validators/common.js';
export const settingsBody = z.object({
  shop_name: reqText(120), address: optText(300), phone: optText(50),
  email: z.preprocess((v) => (v === '' ? null : v), z.string().trim().email().nullable().optional()),
  invoice_footer: optText(300),
  invoice_prefix: z.string().trim().min(1).max(10).regex(/^[A-Za-z0-9]+$/, 'Letters and numbers only').optional(),
  currency: z.string().trim().min(1).max(8).optional(),
  payment_methods: z.array(z.string().trim().min(1).max(40)).min(1).max(20).optional(),
}).partial();
export const auditQuery = z.object({ ...pageQuery });
