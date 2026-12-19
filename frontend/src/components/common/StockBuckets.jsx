import { fmtNum } from '../../utils/format.jsx';
/** Shop and godown stock are separate buckets; both are always shown side by side. */
export default function StockBuckets({ shop, godown, min }) {
  const total = (shop || 0) + (godown || 0);
  const low = min !== undefined && total <= min;
  return (
    <div className="flex items-center gap-1.5 tnum">
      <span className="inline-flex items-center gap-1 rounded-md bg-primary-soft text-primary px-1.5 py-0.5 text-xs font-medium" title="Shop stock">S {fmtNum(shop)}</span>
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 text-ink px-1.5 py-0.5 text-xs font-medium" title="Godown stock">G {fmtNum(godown)}</span>
      <span className={`text-xs font-semibold ${total === 0 ? 'text-danger' : low ? 'text-warning' : 'text-ink'}`}>= {fmtNum(total)}</span>
    </div>
  );
}
