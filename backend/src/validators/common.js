import { z } from 'zod';

export const uuid = z.string().uuid();
export const idParam = z.object({ id: uuid });
/** Trimmed text; empty string becomes null so optional form fields store NULL. */
export const optText = (max = 255) =>
  z.preprocess((v) => (typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v), z.string().max(max).nullable().optional());
export const reqText = (max = 255) => z.string().trim().min(1, 'Required').max(max);
const emptyToUndef = (v) => (v === '' || v === null ? undefined : v);
export const money = z.preprocess(emptyToUndef, z.coerce.number().min(0).max(1e10)).transform((n) => Math.round(n * 100) / 100);
export const optMoney = z.preprocess(emptyToUndef, z.coerce.number().min(0).max(1e10).optional()).transform((n) => (n === undefined ? undefined : Math.round(n * 100) / 100));
export const posInt = z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(1e8));
export const nonNegInt = z.preprocess(emptyToUndef, z.coerce.number().int().min(0).max(1e8));
export const optNonNegInt = z.preprocess(emptyToUndef, z.coerce.number().int().min(0).max(1e8).optional());
export const optUuid = z.preprocess((v) => (v === '' ? null : v), uuid.nullable().optional());
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const boolQ = z.preprocess((v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined), z.boolean().optional());

export const pageQuery = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
};
export const rangeQuery = {
  range: z.enum(['today', 'yesterday', 'last_7_days', 'last_30_days', 'this_month', 'prev_month', 'this_year', 'custom']).optional(),
  from: dateStr.optional(),
  to: dateStr.optional(),
};
