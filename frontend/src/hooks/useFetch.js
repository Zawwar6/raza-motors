import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/api.js';

/** Loads data when deps change. Returns { data, meta, loading, error, reload }. Ignores stale responses. */
export function useFetch(fetcher, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, meta: null, loading: enabled, error: null });
  const seq = useRef(0);
  const ref = useRef(fetcher);
  ref.current = fetcher;

  const run = useCallback(async () => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await ref.current();
      if (id === seq.current) setState({ data: res?.data ?? null, meta: res?.meta ?? null, loading: false, error: null });
    } catch (e) {
      if (id === seq.current) setState((s) => ({ ...s, loading: false, error: errorMessage(e) }));
    }
  }, []);

  useEffect(() => { if (enabled) run(); else setState((s) => ({ ...s, loading: false })); }, [...deps, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: run };
}

export function useDebounce(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t); }, [value, delay]);
  return v;
}
