import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { env, configStatus, missingConfig } from './config/env.js';
import { createRequireAuth } from './middleware/auth.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { publicAuthRoutes } from './modules/auth/auth.routes.js';
import { createApiRouter } from './routes/index.js';

/** App factory. `verifyToken` can be injected (tests); production uses Supabase Auth. */
export const createApp = ({ verifyToken } = {}) => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());
  app.use(cors({
    origin: (origin, cb) => (!origin || env.corsOrigins.includes(origin) ? cb(null, true) : cb(new Error('Origin not allowed by CORS'))),
    credentials: true,
  }));
  app.use(express.json({ limit: '60mb' }));
  app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (req, res) =>
    res.json({ success: true, data: { status: 'ok', config: configStatus(), missing: missingConfig() } }));
  app.use('/api/auth', publicAuthRoutes);
  app.use('/api', createRequireAuth(verifyToken), createApiRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

const app = createApp();
export default app;