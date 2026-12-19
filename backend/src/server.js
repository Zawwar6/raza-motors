import { createApp } from './app.js';
import { env, missingConfig } from './config/env.js';
import { closePool } from './config/database.js';

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`Raza Motors API listening on http://localhost:${env.port}`);
  const missing = missingConfig();
  if (missing.length) {
    console.warn(`\n  Configuration incomplete. Missing: ${missing.join(', ')}\n  Copy backend/.env.example to backend/.env and fill the values (see README).\n`);
  }
});
const shutdown = () => server.close(async () => { await closePool(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
