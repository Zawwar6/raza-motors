// Starts the API on port 4000 against the disposable test database, seeded from the real ZAWWAR.xlsx.
// Auth is stubbed ONLY here (token "test-token") so a browser can be driven without a Supabase project.
import { readFileSync } from 'node:fs';
import { resetDatabase, query } from './helpers.js';

const { createApp } = await import('../src/app.js');
await resetDatabase();
const { rows } = await query("insert into auth.users(email, raw_user_meta_data) values ('operator@raza.test', '{\"full_name\":\"Operator\"}') returning id");
const app = createApp({ verifyToken: async (t) => (t === 'test-token' ? { id: rows[0].id, email: 'operator@raza.test' } : null) });
const server = app.listen(4000, async () => {
  const H = { Authorization: 'Bearer test-token' };
  const fd = new FormData();
  fd.append('file', new Blob([readFileSync(new URL('./fixtures/ZAWWAR.xlsx', import.meta.url))]), 'ZAWWAR.xlsx');
  const prev = (await (await fetch('http://localhost:4000/api/excel/preview', { method: 'POST', headers: H, body: fd })).json()).data;
  const imp = await (await fetch('http://localhost:4000/api/excel/import', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: 'ZAWWAR.xlsx', strategy: 'skip', mapping: prev.mapping, rows: prev.rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw, data: r.data })) }) })).json();
  console.log('SEEDED', JSON.stringify(imp.data.success), 'rows; API ready on 4000');
});
process.on('SIGTERM', () => server.close(() => process.exit(0)));
