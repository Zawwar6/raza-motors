import { useState } from 'react';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { getMovements } from '../services/inventoryService.js';
import { fmtDateTime, MOVEMENT_LABELS } from '../../../utils/format.jsx';

const TYPES = Object.entries(MOVEMENT_LABELS);
export default function MovementsTable({ fixed = {}, showFilters = true }) {
  const [q, setQ] = useState(''); const [type, setType] = useState(''); const [location, setLocation] = useState(''); const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const { data, meta, loading, error, reload } = useFetch(() => getMovements({ ...fixed, q: dq, type, location, page, limit: 20 }), [dq, type, location, page, JSON.stringify(fixed)]);
  return (
    <>
      {showFilters && (
        <div className="p-4 flex flex-col sm:flex-row gap-2 border-b border-line">
          <SearchInput className="flex-1" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search item code or genuine number" />
          <select className="input sm:!w-44" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">All movement types</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className="input sm:!w-36" value={location} onChange={(e) => { setLocation(e.target.value); setPage(1); }}><option value="">Shop & godown</option><option value="shop">Shop</option><option value="godown">Godown</option></select>
        </div>)}
      <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} columns={[
        { key: 'created_at', header: 'Date & time', render: (r) => fmtDateTime(r.created_at) },
        { key: 'movement_type', header: 'Type', render: (r) => <span className="font-medium">{MOVEMENT_LABELS[r.movement_type]}</span> },
        { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.brand}</span></> },
        { key: 'partner_name', header: 'Partner' },
        { key: 'location_type', header: 'Bucket', render: (r) => (r.location_type === 'shop' ? 'Shop' : r.godown_name || 'Godown') },
        { key: 'quantity', header: 'Change', align: 'right', render: (r) => <span className={`font-semibold ${r.quantity > 0 ? 'text-success' : 'text-danger'}`}>{r.quantity > 0 ? '+' : ''}{r.quantity}</span> },
        { key: 'balance_after', header: 'Balance', align: 'right' },
        { key: 'note', header: 'Reference', render: (r) => r.invoice_no || r.vendor_name || r.note || '—' }]} />
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}
