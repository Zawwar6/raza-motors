import { z } from 'zod';
import { reqText, optText, uuid, optUuid, posInt, pageQuery, boolQ } from '../../validators/common.js';
export const godownBody = z.object({ name: reqText(80), address: optText(255), is_active: z.boolean().optional() });
export const godownUpdate = godownBody.partial();
export const transferBody = z.object({
  partner_inventory_id: uuid, direction: z.enum(['shop_to_godown', 'godown_to_shop']),
  godown_id: optUuid, quantity: posInt, godown_location: optText(100), note: optText(500),
});
export const inventoryQuery = z.object({
  q: z.string().trim().max(100).optional(), partnerId: uuid.optional(), godownId: uuid.optional(),
  location: z.string().trim().max(100).optional(), inStock: boolQ, ...pageQuery,
});
