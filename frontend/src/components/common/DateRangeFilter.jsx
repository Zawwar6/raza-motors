import { RANGES } from '../../constants/index.js';
export default function DateRangeFilter({ value, onChange, ranges = RANGES }) {
  const { range, from, to } = value;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="input !w-auto" value={range} onChange={(e) => onChange({ ...value, range: e.target.value })} aria-label="Date range">
        {ranges.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      {range === 'custom' && (
        <>
          <input type="date" className="input !w-auto" value={from || ''} onChange={(e) => onChange({ ...value, from: e.target.value })} aria-label="From date" />
          <span className="text-ink-muted">to</span>
          <input type="date" className="input !w-auto" value={to || ''} onChange={(e) => onChange({ ...value, to: e.target.value })} aria-label="To date" />
        </>
      )}
    </div>
  );
}
