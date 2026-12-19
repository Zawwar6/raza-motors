import { z } from 'zod';
import { reqText, optText, optUuid, uuid, money, dateStr, pageQuery } from '../../validators/common.js';
export const expenseBody = z.object({
  title: reqText(150), category_id: optUuid, amount: money.refine((n) => n > 0, 'Amount must be greater than zero'),
  expense_date: dateStr.optional(), payment_method: optText(50), description: optText(500),
});
export const expenseUpdate = expenseBody.partial();
export const listQuery = z.object({
  q: z.string().trim().max(100).optional(), categoryId: uuid.optional(), from: dateStr.optional(), to: dateStr.optional(), ...pageQuery,
});
export const summaryQuery = z.object({ groupBy: z.enum(['day', 'month']).default('day'), from: dateStr.optional(), to: dateStr.optional() });
export const categoryBody = z.object({ name: reqText(80), is_active: z.boolean().optional() });
export const categoryUpdate = categoryBody.partial();
