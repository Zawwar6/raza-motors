import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';

// Tests run against a DEDICATED, disposable PostgreSQL database (its schema is dropped and rebuilt).
// Example: TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/raza_test npm test
const TEST_URL = process.env.TEST_DATABASE_URL || 'postgresql://raza:raza@localhost:5432/raza_test';
if (!/test/i.test(new URL(TEST_URL).pathname)) throw new Error('TEST_DATABASE_URL must point at a database whose name contains "test"');
process.env.DATABASE_URL = TEST_URL;
process.env.DATABASE_SSL = 'false';

const { createApp } = await import('../src/app.js');
const { query, closePool } = await import('../src/config/database.js');
export { query, closePool };

export const TEST_TOKEN = 'test-token';
const sqlDir = (rel) => new URL(rel, import.meta.url);
export const resetDatabase = async () => {
  const c = new pg.Client({ connectionString: TEST_URL });
  await c.connect();
  try {
    await c.query('drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists extensions cascade; create schema public;');
    await c.query(readFileSync(sqlDir('../../supabase/tests/00_supabase_stub.sql'), 'utf8'));
    const dir = sqlDir('../../supabase/migrations/');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await c.query(readFileSync(new URL(f, dir), 'utf8'));
  } finally { await c.end(); }
};

export const startApp = async () => {
  const { rows } = await query("insert into auth.users(email) values ('operator@raza.test') returning id");
  const userId = rows[0].id;
  const app = createApp({ verifyToken: async (t) => (t === TEST_TOKEN ? { id: userId, email: 'operator@raza.test' } : null) });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://localhost:${server.address().port}`;
  const call = async (method, path, body, { raw = false, token = TEST_TOKEN } = {}) => {
    const res = await fetch(base + path, {
      method, headers: { ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    if (raw) return res;
    const json = await res.json().catch(() => null);
    return { status: res.status, ...json };
  };
  return { server, call, userId, close: () => new Promise((r) => server.close(r)) };
};
