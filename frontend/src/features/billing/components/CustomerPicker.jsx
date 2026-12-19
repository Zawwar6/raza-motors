import { useEffect, useRef, useState } from 'react';
import { UserPlus, UserRound, X } from 'lucide-react';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { searchCustomers } from '../services/billingService.js';
import CustomerFormModal from '../../customers/components/CustomerFormModal.jsx';

export default function CustomerPicker({ value, onChange }) {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [adding, setAdding] = useState(false);
  const dq = useDebounce(q, 250);
  const { data } = useFetch(() => searchCustomers({ q: dq }), [dq]);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  const pick = (c) => { onChange(c); setOpen(false); setQ(''); };
  return (
    <div ref={ref} className="relative">
      <label className="label">Customer</label>
      {value && !open ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-line-strong px-3 py-2">
          <div className="flex items-center gap-2 min-w-0"><UserRound className="h-4 w-4 text-ink-muted shrink-0" />
            <div className="min-w-0"><p className="font-medium truncate">{value.name}</p>{value.phone && <p className="text-xs text-ink-muted">{value.phone}</p>}</div></div>
          <button className="btn-ghost btn-sm" onClick={() => setOpen(true)}>Change</button>
        </div>
      ) : (
        <input className="input" autoFocus={open} placeholder="Search customer by name or phone…" value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} />
      )}
      {open && (
        <div className="absolute z-20 mt-1 w-full card shadow-pop max-h-72 overflow-y-auto">
          {(data || []).map((c) => (
            <button key={c.id} onClick={() => pick(c)} className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50">
              <span><span className="font-medium">{c.name}</span>{c.phone && <span className="text-ink-muted"> · {c.phone}</span>}</span>
              {c.is_walk_in ? <span className="text-xs text-ink-muted">no details</span> : c.outstanding_balance > 0 && <span className="text-xs text-warning">owes {Math.round(c.outstanding_balance)}</span>}
            </button>))}
          <button onClick={() => { setAdding(true); setOpen(false); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-primary hover:bg-primary-soft border-t border-line"><UserPlus className="h-4 w-4" />Add new customer</button>
          <button onClick={() => setOpen(false)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-ink-muted hover:bg-slate-50 border-t border-line"><X className="h-4 w-4" />Close</button>
        </div>)}
      {adding && <CustomerFormModal onClose={() => setAdding(false)} onDone={(c) => { setAdding(false); onChange(c); }} />}
    </div>
  );
}
