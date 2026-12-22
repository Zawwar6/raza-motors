import { ApiError } from '../utils/ApiError.js';
import { getSupabaseAdmin } from '../config/supabase.js';
import { query } from '../config/database.js';

/** Default verifier: asks Supabase Auth to validate the bearer token. Returns { id, email } or null. */
export const supabaseVerifier = async (token) => {
  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data?.user) return null;
  return { id: data.user.id, email: data.user.email };
};

/**
 * Builds the auth middleware. `verifyToken` is injectable so tests can run without Supabase.
 * After verification the user's profile must exist and be active (this is how extra users
 * can be switched off later).
 */
export const createRequireAuth = (verifyToken = supabaseVerifier) => async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) throw ApiError.unauthorized();
    const identity = await verifyToken(token);
    if (!identity) throw ApiError.unauthorized('Session expired. Please sign in again.');
    const { rows } = await query('select id, full_name, role, workspace, is_active from profiles where id = $1', [identity.id]);
    const profile = rows[0];
    if (!profile || !profile.is_active) throw ApiError.forbidden('This account is not active');
    if (!['shop', 'godown'].includes(profile.workspace)) {
    throw ApiError.forbidden('No valid workspace assigned to this account');
  }
    req.user = { id: profile.id, email: identity.email, fullName: profile.full_name, role: profile.role, workspace: profile.workspace };
    req.token = token;
    next();
  } catch (err) { next(err); }
};

export const requireAdmin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : next(ApiError.forbidden('Administrator access required'));
