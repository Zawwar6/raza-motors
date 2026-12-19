import SearchInput from '../../../components/common/SearchInput.jsx';

export default function InventoryFilters({ state, lookups, showPartner = true }) {
  const { q, setQ, filters, setFilters } = state;
  const set = (patch) => setFilters({ ...filters, ...patch });
  return (
    <div className="p-4 space-y-3 border-b border-line">
      <div className="flex flex-col lg:flex-row gap-3">
        <SearchInput className="flex-1" value={q} onChange={setQ} autoFocus
          placeholder="Search by item code, genuine type & number, or PART2 (e.g. 32478 or 80327-32478)" />
        <label className="flex items-center gap-2 text-[13px] text-ink-muted whitespace-nowrap">
          <input type="checkbox" className="h-4 w-4 rounded border-line-strong text-primary" checked={filters.includeDescription} onChange={(e) => set({ includeDescription: e.target.checked })} />
          Also search description
        </label>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {showPartner && (
          <select className="input" value={filters.partnerId} onChange={(e) => set({ partnerId: e.target.value })} aria-label="Partner">
            <option value="">All partners</option>{lookups.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>)}
        <select className="input" value={filters.brand} onChange={(e) => set({ brand: e.target.value })} aria-label="Brand">
          <option value="">All brands</option>{lookups.brands.map((b) => <option key={b}>{b}</option>)}
        </select>
        <select className="input" value={filters.type} onChange={(e) => set({ type: e.target.value })} aria-label="Type">
          <option value="">All types</option>{lookups.types.map((b) => <option key={b}>{b}</option>)}
        </select>
        <input className="input" list="loc-list" placeholder="Location (e.g. A5)" value={filters.location} onChange={(e) => set({ location: e.target.value })} aria-label="Location" />
        <datalist id="loc-list">{lookups.locations.map((l) => <option key={l} value={l} />)}</datalist>
        <label className="flex items-center gap-2 text-[13px] px-2 h-9 rounded-lg border border-line-strong bg-white">
          <input type="checkbox" className="h-4 w-4 rounded border-line-strong text-primary" checked={filters.lowStock} onChange={(e) => set({ lowStock: e.target.checked })} /> Low stock only
        </label>
      </div>
    </div>
  );
}
