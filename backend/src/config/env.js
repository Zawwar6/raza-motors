import 'dotenv/config';

const bool = (v, d) => (v === undefined ? d : !['false', '0', 'no'].includes(String(v).toLowerCase()));

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
  databaseSsl: bool(process.env.DATABASE_SSL, true),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
};

export const configStatus = () => ({
  database: Boolean(env.databaseUrl),
  supabaseAuth: Boolean(env.supabaseUrl && env.supabaseAnonKey && env.supabaseServiceKey),
});

/** Names of variables still missing; used for the startup banner and /api/health. */
export const missingConfig = () => {
  const miss = [];
  if (!env.databaseUrl) miss.push('DATABASE_URL');
  if (!env.supabaseUrl) miss.push('SUPABASE_URL');
  if (!env.supabaseAnonKey) miss.push('SUPABASE_ANON_KEY');
  if (!env.supabaseServiceKey) miss.push('SUPABASE_SERVICE_ROLE_KEY');
  return miss;
};
