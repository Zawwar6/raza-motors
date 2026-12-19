import { z } from 'zod';
import { pageQuery } from '../../validators/common.js';

export const importBody = z.object({
  fileName: z.string().trim().min(1).max(255),
  strategy: z.enum(['skip', 'update', 'add']),
  mapping: z.record(z.number().int().nullable()).optional(),
  rows: z.array(z.object({
    rowNumber: z.number().int().min(1),
    raw: z.record(z.any()).optional(),
    data: z.record(z.any()),
    skip: z.boolean().optional(),
  })).min(1, 'There are no rows to import').max(50000),
});
export const historyQuery = z.object({ ...pageQuery });
export const mappingField = z.preprocess((v) => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return undefined; } },
  z.record(z.number().int().nullable()).optional());
export const validateBody = z.object({
  rows: z.array(z.object({ rowNumber: z.number().int().min(1), raw: z.record(z.any()).optional(), data: z.record(z.any()) })).min(1).max(50000),
});
