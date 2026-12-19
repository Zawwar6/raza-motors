import DataTable from '../../../components/common/DataTable.jsx';
import StockBuckets from '../../../components/common/StockBuckets.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { SearchX } from 'lucide-react';
import { Highlight, fmtMoney } from '../../../utils/format.jsx';

export default function InventoryTable({ rows, term, loading, error, onRetry, actions, onRowClick, showCost = true }) {
  const columns = [
    { key: 'item_code', header: 'Item code', render: (r) => <span className="font-semibold"><Highlight text={r.item_code} term={term} /></span> },
    { key: 'description', header: 'Description', render: (r) => <div className="min-w-[150px]">{r.description || '—'}<div className="text-xs text-ink-muted">{[r.size_id && `ID ${r.size_id}`, r.size_od && `OD ${r.size_od}`, r.size_wt && `WT ${r.size_wt}`, r.size_th && `TH ${r.size_th}`].filter(Boolean).join(' · ')}</div></div> },
    { key: 'brand', header: 'Brand' },
    { key: 'type', header: 'Type' },
    { key: 'gen_number', header: 'Genuine type & no.', render: (r) => <Highlight text={r.gen_number} term={term} /> },
    { key: 'part2', header: 'PART2', render: (r) => <Highlight text={r.part2} term={term} /> },
    { key: 'partner_name', header: 'Partner', render: (r) => <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium">{r.partner_name}</span> },
    { key: 'rate', header: 'Rate', align: 'right', render: (r) => fmtMoney(r.rate) },
    ...(showCost ? [{ key: 'cost', header: 'Cost', align: 'right', render: (r) => fmtMoney(r.cost) }] : []),
    { key: 'stock', header: 'Stock (shop · godown)', render: (r) => <StockBuckets shop={r.shop_qty} godown={r.godown_qty} min={r.min_stock} /> },
    { key: 'loc', header: 'Location', render: (r) => <div className="text-xs leading-4"><div>Shop: <b>{r.shop_location || '—'}</b></div><div>Godown: <b>{r.godown_location || '—'}</b></div></div> },
    ...(actions ? [{ key: 'actions', header: '', align: 'right', render: (r) => <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>{actions(r)}</div> }] : []),
  ];
  return (
    <DataTable columns={columns} rows={rows} rowKey="inventory_id" loading={loading} error={error} onRetry={onRetry} onRowClick={onRowClick}
      empty={<EmptyState icon={SearchX} title="No matching stock records" message={term ? `Nothing matches “${term}”. Try a shorter part of the code or remove filters.` : 'Add products manually or import your Excel inventory.'} />} />
  );
}
