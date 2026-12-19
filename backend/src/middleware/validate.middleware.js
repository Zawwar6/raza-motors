/** validate({ body, query, params }) with zod schemas. Parsed (coerced) values replace the originals. */
export const validate = (schemas) => (req, res, next) => {
  try {
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) {
        const parsed = schemas[part].parse(req[part] ?? {});
        if (part === 'query') { req.validatedQuery = parsed; } else { req[part] = parsed; }
      }
    }
    if (!req.validatedQuery) req.validatedQuery = req.query;
    next();
  } catch (err) { next(err); }
};
