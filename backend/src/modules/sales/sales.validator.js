import { z } from 'zod';
import { uuid, optUuid, optText, optMoney, money, posInt, pageQuery, dateStr } from '../../validators/common.js';

export const saleItem = z.object({
  partner_inventory_id: uuid,
  location: z.enum(['shop', 'godown']),
  godown_id: optUuid,
  quantity: posInt,
  unit_price: money,
  discount: optMoney,
});
export const createBody = z.object({
  invoice_type: z.literal('seller').optional(),
  customer_id: optUuid,
  sale_date: dateStr.optional(),
  items: z.array(saleItem).min(1, 'Add at least one item').max(200),
  discount: optMoney, amount_paid: optMoney,
  payment_method: optText(50), notes: optText(500),
  idempotency_key: z.string().trim().min(8).max(100),
});
const retailerItems = z.array(z.object({
  description: z.string().trim().min(1).max(500),
  amount: money,
})).min(1, 'Add at least one item').max(200);
export const retailerCreateBody = z.object({
  invoice_type: z.literal('retailer'),
  sale_date: dateStr.optional(),
  items: retailerItems,
  idempotency_key: z.string().trim().min(8).max(100),
});
export const retailerUpdateBody = z.object({
  sale_date: dateStr.optional(),
  items: retailerItems,
});
export const invoiceCreateBody = z.union([retailerCreateBody, createBody]);
export const cancelBody = z.object({ reason: optText(300) });
export const paymentBody = z.object({ amount: money.refine((n) => n > 0, 'Amount must be greater than zero'), method: optText(50), reference: optText(100), note: optText(300) });
export const listQuery = z.object({
  q: z.string().trim().max(100).optional(), invoiceNo: z.string().trim().max(50).optional(),
  customerId: uuid.optional(), from: dateStr.optional(), to: dateStr.optional(),
  status: z.enum(['completed', 'cancelled']).optional(), paymentStatus: z.enum(['paid', 'partial', 'unpaid']).optional(),
  ...pageQuery,
});
