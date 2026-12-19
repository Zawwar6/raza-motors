import { z } from 'zod';
import { reqText } from '../../validators/common.js';
export const partnerBody = z.object({ name: reqText(80), is_active: z.boolean().optional() });
export const partnerUpdate = partnerBody.partial();
