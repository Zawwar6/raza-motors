export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const ok = (res, data, meta) => res.json({ success: true, data, ...(meta ? { meta } : {}) });
export const created = (res, data) => res.status(201).json({ success: true, data });

export const parsePage = (query, { defaultLimit = 25, maxLimit = 200 } = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
};

export const pageMeta = ({ page, limit }, total) => ({
  page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)),
});
