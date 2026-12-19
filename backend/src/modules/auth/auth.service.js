import { getSupabaseAnon, getSupabaseAdmin } from '../../config/supabase.js';
import { query } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';

const sessionOut = (s) => ({
  accessToken: s.access_token, refreshToken: s.refresh_token, expiresAt: s.expires_at,
});

const profileOf = async (id) => {
  const { rows } = await query('select id, full_name, role, is_active from profiles where id = $1', [id]);
  return rows[0];
};

export const login = async ({ email, password }) => {
  const { data, error } = await getSupabaseAnon().auth.signInWithPassword({ email, password });
  if (error || !data?.session) throw ApiError.unauthorized('Incorrect email or password');
  const profile = await profileOf(data.user.id);
  if (!profile?.is_active) throw ApiError.forbidden('This account is not active');
  return {
    session: sessionOut(data.session),
    user: { id: data.user.id, email: data.user.email, fullName: profile.full_name, role: profile.role },
  };
};

export const refresh = async (refreshToken) => {
  const { data, error } = await getSupabaseAnon().auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data?.session) throw ApiError.unauthorized('Session expired. Please sign in again.');
  return { session: sessionOut(data.session) };
};

export const logout = async (token) => {
  try { await getSupabaseAdmin().auth.admin.signOut(token); } catch { /* token may already be invalid */ }
};

export const changePassword = async (user, { currentPassword, newPassword }) => {
  const { error } = await getSupabaseAnon().auth.signInWithPassword({ email: user.email, password: currentPassword });
  if (error) throw ApiError.badRequest('Current password is incorrect');
  const { error: upErr } = await getSupabaseAdmin().auth.admin.updateUserById(user.id, { password: newPassword });
  if (upErr) throw ApiError.badRequest(upErr.message);
};

export const updateProfile = async (user, { fullName }) => {
  await query('update profiles set full_name = $1 where id = $2', [fullName, user.id]);
  return { ...user, fullName };
};

/** Admin only: add another authorised user later (the three partners do not need logins now). */
export const createUser = async ({ email, password, fullName, role }) => {
  const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName },
  });
  if (error) throw ApiError.badRequest(error.message);
  await query('update profiles set full_name = $1, role = $2 where id = $3', [fullName, role, data.user.id]);
  return { id: data.user.id, email, fullName, role };
};

export const listUsers = async () =>
  (await query('select id, full_name, role, is_active, created_at from profiles order by created_at')).rows;
