import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, tokens } from '../lib/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokens.access));

  // Persistent session: if a token is stored, restore the user on page load.
  useEffect(() => {
    if (!tokens.access) { setLoading(false); return; }
    get('/auth/me').then((r) => setUser(r.data.user)).catch(() => tokens.clear()).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('rm:logout', onLogout);
    return () => window.removeEventListener('rm:logout', onLogout);
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await post('/auth/login', { email, password });
    tokens.set(r.data.session);
    setUser(r.data.user);
  }, []);

  const logout = useCallback(async () => {
    try { await post('/auth/logout'); } catch { /* ignore */ }
    tokens.clear(); setUser(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
