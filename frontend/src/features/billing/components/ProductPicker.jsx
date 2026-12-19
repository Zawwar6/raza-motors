import { useState } from 'react';
import { PackageSearch, Plus } from 'lucide-react';
import SearchInput from '../../../components/common/SearchInput.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { stockOptions } from '../services/billingService.js';
import { Highlight, fmtMoney } from '../../../utils/format.jsx';

/** Shows EVERY matching partner/brand variation with its stock per bucket; the operator picks the partner + source. */
export default function ProductPicker({ onAdd, cartQty }) {
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 250);
  const { data, loading, error } = useFetch(() => stockOptions({ q: dq, includeDescription: true }), [dq], { enabled: dq.trim().length > 0 });
  const used = (r, loc, gid) => cartQty(r.inventory_id, loc, gid);
  const Bucket = ({ r, loc, gid, label, qty }) => {
    const left = qty - used(r, loc, gid);
    return (
      <button disabled={left <= 0} onClick={() => onAdd(r, loc, gid, qty, label)}
        className="group inline-flex items-center gap-2 rounded-lg border border-line-strong bg-white px-2.5 h-8 text-[13px] hover:border-primary hover:bg-primary-soft disabled:opacity-40 disabled:hover:bg-white disabled:hover:border-line-strong">
        <span className="font-medium">{label}</span><span className="tnum text-ink-muted group-hover:text-primary">{left} left</span><Plus className="h-3.5 w-3.5" />
      </button>);
  };
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b border-line">
        <SearchInput value={q} onChange={setQ} autoFocus placeholder="Search item code, genuine type & number, PART2 or description" />
      </div>
      <div className="max-h-[420px] overflow-y-auto divide-y divide-line">
        {!dq.trim() && <EmptyState icon={PackageSearch} title="Search for a product to add" message="Every partner and brand variation that is in stock will be listed so you can choose whose stock to sell." />}
        {dq.trim() && loading && !data && <LoadingSpinner />}
        {error && <p className="p-4 text-danger">{error}</p>}
        {dq.trim() && data && !data.length && !loading && <EmptyState title="No in-stock match" message={`Nothing in stock matches “${dq}”.`} />}
        {(data || []).map((r) => (
          <div key={r.inventory_id} className="p-3.5 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
            <div className="min-w-0">
              <p><span className="font-semibold"><Highlight text={r.item_code} term={dq} /></span> <span className="text-ink-muted">— {r.description || 'No description'}</span></p>
              <p className="text-xs text-ink-muted mt-0.5">
                {[r.brand, r.type].filter(Boolean).join(' · ')}{r.gen_number && <> · Gen <Highlight text={r.gen_number} term={dq} /></>}{r.part2 && <> · PART2 <Highlight text={r.part2} term={dq} /></>}
              </p>
              <p className="mt-1 flex items-center gap-2"><span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium">{r.partner_name}</span><span className="font-semibold tnum">{fmtMoney(r.rate)}</span></p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {r.shop_qty > 0 && <Bucket r={r} loc="shop" gid={null} label={`Shop${r.shop_location ? ` (${r.shop_location})` : ''}`} qty={r.shop_qty} />}
              {r.godown_buckets.map((g) => <Bucket key={g.godown_id} r={r} loc="godown" gid={g.godown_id} label={`${g.godown_name}${g.location ? ` (${g.location})` : ''}`} qty={g.quantity} />)}
            </div>
          </div>))}
      </div>
    </div>
  );
}
