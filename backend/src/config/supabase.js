import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let admin; let anon;

const notConfigured = () => {
  const e = new Error('Supabase is not configured. Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY in backend/.env.');
  e.status = 503;
  return e;
};

/** Service-role client. Server-side only. */
export const getSupabaseAdmin = () => {
  if (!env.supabaseUrl || !env.supabaseServiceKey) throw notConfigured();
  admin ||= createClient(env.supabaseUrl, env.supabaseServiceKey, opts);
  return admin;
};

/** Anon client used only to verify passwords / refresh sessions. */
export const getSupabaseAnon = () => {
  if (!env.supabaseUrl || !env.supabaseAnonKey) throw notConfigured();
  anon ||= createClient(env.supabaseUrl, env.supabaseAnonKey, opts);
  return anon;
};
