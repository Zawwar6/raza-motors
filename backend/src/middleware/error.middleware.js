import { ZodError } from 'zod';
import multer from 'multer';

export const notFoundHandler = (req, res) =>
  res.status(404).json({ success: false, error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });

/** Single place where every error becomes a consistent JSON response. */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof ZodError) {
    status = 400; message = 'Validation failed';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err instanceof multer.MulterError) {
    status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 25 MB)' : err.message;
  } else if (err.type === 'entity.too.large') {
    status = 413; message = 'Request body is too large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400; message = 'Malformed JSON body';
  } else if (err.code && typeof err.code === 'string' && err.code.length === 5 && err.severity) {
    // PostgreSQL errors
    if (err.code === 'RZ001') { status = 409; }              // business rule raised by our SQL functions
    else if (err.code === '23505') { status = 409; message = 'A matching record already exists'; details = err.detail; }
    else if (err.code === '23503') { status = 409; message = 'This record is referenced by other data and cannot be changed this way'; }
    else if (err.code === '23514' || err.code === '22P02' || err.code === '22003') { status = 400; message = 'Invalid value supplied'; details = err.detail || err.message; }
    else { status = 500; message = 'Database error'; }
  }

  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({ success: false, error: { message, ...(details ? { details } : {}) } });
};
