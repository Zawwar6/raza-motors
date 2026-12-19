import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Bell, Menu, Search, UserRound } from 'lucide-react';
import Breadcrumbs, { labelFor } from './Breadcrumbs.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDebounce, useFetch } from '../../hooks/useFetch.js';
import { get } from '../../lib/api.js';

const FIELD = { item_code: 'Item code', gen_number: 'Genuine no.', part2: 'PART2' };

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const dq = useDebounce(q, 250);
  const { data } = useFetch(() => get('/products/suggest', { q: dq }), [dq], { enabled: dq.trim().length > 0 });
  const box = useRef(null);
  useEffect(() => {
    const h = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  const go = (term) => { setOpen(false); setQ(''); nav(`/inventory?q=${encodeURIComponent(term)}`); };
  return (
    <div ref={box} className="relative w-full max-w-md">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
      <input className="input pl-9 bg-slate-50" placeholder="Search item code, genuine no. or PART2…" value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) go(q.trim()); if (e.key === 'Escape') setOpen(false); }} aria-label="Global product search" />
      {open && q.trim() && (
        <div className="absolute z-30 mt-1 w-full card shadow-pop overflow-hidden">
          {(data || []).map((s) => (
            <button key={`${s.field}-${s.value}`} className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50" onClick={() => go(s.value)}>
              <span className="font-medium">{s.value}</span><span className="text-xs text-ink-muted">{FIELD[s.field]}</span>
            </button>
          ))}
          <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-primary hover:bg-primary-soft border-t border-line" onClick={() => go(q.trim())}>
            <Search className="h-4 w-4" /> Search all variations of “{q.trim()}”
          </button>
        </div>
      )}
    </div>
  );
}

export default function Header({ onMenu }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const first = pathname.split('/').filter(Boolean)[0];
  const { data: summary } = useFetch(() => get('/inventory/summary'), [pathname]);
  const low = summary?.low_stock || 0;
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-line">
      <div className="h-16 px-4 sm:px-6 flex items-center gap-3">
        <button className="btn-icon lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
        <div className="hidden md:block min-w-[140px]">
          <p className="font-semibold leading-tight">{first ? labelFor(first) : 'Dashboard'}</p>
          <Breadcrumbs />
        </div>
        <div className="flex-1 flex justify-center md:justify-end lg:justify-center"><GlobalSearch /></div>
        <Link to="/inventory?lowStock=true" className="btn-icon relative" aria-label={`${low} low stock items`} title="Low stock items">
          <Bell className="h-[18px] w-[18px]" />
          {low > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-semibold flex items-center justify-center">{low > 99 ? '99+' : low}</span>}
        </Link>
        <Link to="/settings" className="flex items-center gap-2 rounded-lg pl-1 pr-2 h-9 hover:bg-slate-50">
          <span className="h-7 w-7 rounded-full bg-primary-soft text-primary flex items-center justify-center"><UserRound className="h-4 w-4" /></span>
          <span className="hidden sm:block text-sm font-medium max-w-[120px] truncate">{user?.fullName || user?.email}</span>
        </Link>
      </div>
    </header>
  );
}
