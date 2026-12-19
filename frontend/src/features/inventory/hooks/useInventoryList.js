import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { searchInventory } from '../services/inventoryService.js';

/** Search + filter + pagination state for any screen that lists partner stock lines. URL-synced (q, lowStock, partnerId). */
export function useInventoryList(extra = {}) {
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [f, setF] = useState({ partnerId: sp.get('partnerId') || '', brand: '', type: '', location: '', lowStock: sp.get('lowStock') === 'true', includeDescription: false });
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({});
  const dq = useDebounce(q, 300);

  const params = { q: dq, ...f, ...sort, page, limit: 25, ...extra };
  const list = useFetch(() => searchInventory(params), [JSON.stringify(params)]);
  const syncUrl = (next) => { const n = new URLSearchParams(sp); Object.entries(next).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); setSp(n, { replace: true }); };
  return {
    q, setQ: (v) => { setQ(v); setPage(1); syncUrl({ q: v }); }, dq,
    filters: f, setFilters: (v) => { setF(v); setPage(1); syncUrl({ lowStock: v.lowStock ? 'true' : '', partnerId: v.partnerId }); },
    page, setPage, sort, setSort: (s) => { setSort(s); setPage(1); },
    rows: list.data || [], meta: list.meta, loading: list.loading, error: list.error, reload: list.reload,
  };
}
