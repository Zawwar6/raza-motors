import { z } from 'zod';
import { uuid, rangeQuery } from '../../validators/common.js';
export const reportQuery = z.object({
  ...rangeQuery,
  partnerId: uuid.optional(),
  q: z.string().trim().max(100).optional(),
  groupBy: z.enum(['day', 'month', 'year']).optional(),
  format: z.enum(['json', 'xlsx', 'pdf']).optional(),
});
