import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../middleware/validate.middleware.js';
import { requireAdmin } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../utils/http.js';
import * as c from './auth.controller.js';
import * as v from './auth.validator.js';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { message: 'Too many login attempts. Try again in a few minutes.' } },
});

/** Public auth routes (no token needed). */
export const publicAuthRoutes = Router();
publicAuthRoutes.post('/login', loginLimiter, validate({ body: v.loginSchema }), asyncHandler(c.login));
publicAuthRoutes.post('/refresh', validate({ body: v.refreshSchema }), asyncHandler(c.refresh));

/** Routes that need a signed-in user. */
export const privateAuthRoutes = Router();
privateAuthRoutes.post('/logout', asyncHandler(c.logout));
privateAuthRoutes.get('/me', asyncHandler(c.me));
privateAuthRoutes.put('/profile', validate({ body: v.profileSchema }), asyncHandler(c.updateProfile));
privateAuthRoutes.post('/change-password', validate({ body: v.changePasswordSchema }), asyncHandler(c.changePassword));
privateAuthRoutes.get('/users', requireAdmin, asyncHandler(c.listUsers));
privateAuthRoutes.post('/users', requireAdmin, validate({ body: v.createUserSchema }), asyncHandler(c.createUser));
privateAuthRoutes.patch(
  '/users/:id/workspace',
  requireAdmin,
  validate({ body: v.updateUserWorkspaceSchema }),
  asyncHandler(c.updateUserWorkspace)
);