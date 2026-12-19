import { z } from 'zod';
import { uuid, optUuid, optText, reqText, money, nonNegInt, optNonNegInt, boolQ } from '../../validators/common.js';

const productFields = {
  item_code: reqText(100), description: optText(255), brand: optText(100), gen_number: optText(100), type: optText(50),
  size_id: optText(50), size_od: optText(50), size_wt: optText(50), size_th: optText(50),
};
export const createBody = z.object({
  ...productFields,
  partner_id: uuid, part2: optText(100), rate: money, cost: money,
  shop_qty: optNonNegInt, shop_location: optText(100),
  godown_qty: optNonNegInt, godown_id: optUuid, godown_location: optText(100),
  vendor_id: optUuid, min_stock: nonNegInt.optional(),
});
export const updateBody = z.object(productFields).partial().extend({ is_active: z.boolean().optional() });
export const suggestQuery = z.object({ q: z.string().trim().max(100).optional() });
export const getQuery = z.object({ includeInactive: boolQ });
