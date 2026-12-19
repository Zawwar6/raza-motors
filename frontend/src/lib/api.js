import axios from 'axios';

const BASE = import.meta.env.VITE_API_URL || '/api';
const ACCESS = 'rm.access'; const REFRESH = 'rm.refresh';

export const tokens = {
  get access() { return localStorage.getItem(ACCESS); },
  get refresh() { return localStorage.getItem(REFRESH); },
  set({ accessToken, refreshToken }) { localStorage.setItem(ACCESS, accessToken); if (refreshToken) localStorage.setItem(REFRESH, refreshToken); },
  clear() { localStorage.removeItem(ACCESS); localStorage.removeItem(REFRESH); },
};

const api = axios.create({ baseURL: BASE, timeout: 120000 });

api.interceptors.request.use((config) => {
  if (tokens.access) config.headers.Authorization = `Bearer ${tokens.access}`;
  return config;
});

let refreshing = null;
const refreshSession = () => {
  refreshing ||= axios.post(`${BASE}/auth/refresh`, { refreshToken: tokens.refresh })
    .then((r) => { tokens.set(r.data.data.session); })
    .finally(() => { refreshing = null; });
  return refreshing;
};

api.interceptors.response.use((r) => r, async (error) => {
  const { config, response } = error;
  const isAuthCall = config?.url?.startsWith('/auth/login') || config?.url?.startsWith('/auth/refresh');
  if (response?.status === 401 && !isAuthCall && !config._retried && tokens.refresh) {
    config._retried = true;
    try { await refreshSession(); return api(config); } catch { /* fall through to logout */ }
  }
  if (response?.status === 401 && !isAuthCall) {
    tokens.clear();
    window.dispatchEvent(new Event('rm:logout'));
  }
  return Promise.reject(error);
});

/** Human-readable message from any failed request. */
export const errorMessage = (e) => {
  const d = e?.response?.data?.error;
  if (d?.details && Array.isArray(d.details)) return `${d.message}: ${d.details.map((x) => `${x.path} ${x.message}`).join(', ')}`;
  return d?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Is the backend running?' : e?.message) || 'Something went wrong';
};

/** Thin helpers returning the response body: { data, meta }. */
export const get = (url, params) => api.get(url, { params: clean(params) }).then((r) => r.data);
export const post = (url, body, config) => api.post(url, body, config).then((r) => r.data);
export const put = (url, body) => api.put(url, body).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);
export const blob = (url, params) => api.get(url, { params: clean(params), responseType: 'blob' }).then((r) => r);

const clean = (p = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined && v !== null));

/** Save a Blob response as a file (used for PDF / Excel downloads). */
export const saveBlob = (res, fallbackName) => {
  const cd = res.headers['content-disposition'] || '';
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || fallbackName;
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

export default api;
