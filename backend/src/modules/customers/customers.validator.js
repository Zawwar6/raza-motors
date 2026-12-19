import { z } from 'zod';
import { reqText, optText, pageQuery, boolQ } from '../../validators/common.js';
export const customerBody = z.object({
  name: reqText(120), phone: optText(30), email: z.preprocess((v) => (v === '' ? null : v), z.string().trim().email().nullable().optional()),
  address: optText(300), notes: optText(500), is_active: z.boolean().optional(),
});
export const customerUpdate = customerBody.partial();
export const listQuery = z.object({ q: z.string().trim().max(100).optional(), withBalance: boolQ, includeWalkIn: boolQ, ...pageQuery });
