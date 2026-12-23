import pg from 'pg';
import { env } from './env.js';

// Return NUMERIC and BIGINT as JS numbers (all money values have 2 decimals, well inside double precision).
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
// Keep DATE columns as 'YYYY-MM-DD' strings (no timezone shifting).
pg.types.setTypeParser(1082, (v) => v);

let pool;
export const getPool = () => {
  if (!pool) {
    if (!env.databaseUrl) {
      const e = new Error('DATABASE_URL is not configured. Copy backend/.env.example to backend/.env and fill it in.');
      e.status = 503;
      throw e;
    }
    pool = new pg.Pool({
    connectionString: env.databaseUrl,
    ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  });
    pool.on('error', (err) => console.error('Unexpected database error', err.message));
  }
  return pool;
};

/** Parameterised query helper: always pass user input through `params`. */
export const query = (text, params = []) => getPool().query(text, params);

/** Run `fn(client)` inside a transaction; commits on success, rolls back on any error. */
export const withTransaction = async (fn) => {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
};

export const closePool = async () => {
  if (pool) await pool.end();
  pool = undefined;
};
