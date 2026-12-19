import { z } from 'zod';
import { uuid, optUuid, optText, money, optMoney, nonNegInt, optNonNegInt, pageQuery, boolQ, dateStr } from '../../validators/common.js';

export const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  includeDescription: boolQ,
  partnerId: uuid.optional(),
  brand: z.string().trim().max(100).optional(),
  type: z.string().trim().max(100).optional(),
  location: z.string().trim().max(100).optional(),
  vendorId: uuid.optional(),
  lowStock: boolQ,
  inStock: boolQ,
  includeInactive: boolQ,
  sort: z.enum(['item_code', 'partner', 'brand', 'qty', 'rate', 'updated']).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  ...pageQuery,
});

export const lineFields = {
  part2: optText(100), rate: money, cost: money,
  shop_location: optText(100), vendor_id: optUuid, min_stock: nonNegInt.optional(),
};

export const createLineBody = z.object({
  product_id: uuid, partner_id: uuid, ...lineFields,
  shop_qty: optNonNegInt, godown_qty: optNonNegInt, godown_id: optUuid, godown_location: optText(100),
});

export const updateLineBody = z.object({
  part2: optText(100), rate: optMoney, cost: optMoney,
  shop_location: optText(100), vendor_id: optUuid, min_stock: optNonNegInt,
  is_active: z.boolean().optional(),
  godown_locations: z.array(z.object({ godown_id: uuid, location: optText(100) })).optional(),
});

export const adjustBody = z.object({
  partner_inventory_id: uuid,
  location: z.enum(['shop', 'godown']),
  godown_id: optUuid,
  movement_type: z.enum(['stock_in', 'stock_out', 'adjustment']),
  quantity: z.coerce.number().int().refine((n) => n !== 0, 'Quantity cannot be zero'),
  vendor_id: optUuid, cost: optMoney, note: optText(500),
});

export const movementsQuery = z.object({
  inventoryId: uuid.optional(), partnerId: uuid.optional(), productId: uuid.optional(),
  location: z.enum(['shop', 'godown']).optional(),
  type: z.enum(['stock_in', 'stock_out', 'adjustment', 'sale', 'sale_reversal', 'transfer_in', 'transfer_out', 'import']).optional(),
  q: z.string().trim().max(100).optional(),
  from: dateStr.optional(), to: dateStr.optional(), ...pageQuery,
});
