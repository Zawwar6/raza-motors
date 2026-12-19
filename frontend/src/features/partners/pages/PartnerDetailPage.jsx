import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, PackagePlus, Pencil } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { useInventoryList } from '../../inventory/hooks/useInventoryList.js';
import { useLookups } from '../../inventory/hooks/useLookups.js';
import InventoryFilters from '../../inventory/components/InventoryFilters.jsx';
import InventoryTable from '../../inventory/components/InventoryTable.jsx';
import MovementsTable from '../../inventory/components/MovementsTable.jsx';
import StockAdjustModal from '../../inventory/components/StockAdjustModal.jsx';
import TransferModal from '../../inventory/components/TransferModal.jsx';
import EditLineModal from '../../inventory/components/EditLineModal.jsx';
import { getPartnerSummary, getPartnerSales } from '../services/partnerService.js';
import { fmtDate, fmtMoney, fmtNum } from '../../../utils/format.jsx';

function SalesHistory({ id, range }) {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useFetch(() => getPartnerSales(id, { ...(range.range === 'custom' ? { from: range.from, to: range.to } : {}), page, limit: 20 }), [id, page, range.range, range.from, range.to]);
  return (
    <>
      <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} rowKey={(r) => r.sale_id + r.item_code + r.quantity + r.unit_price} columns={[
        { key: 'invoice_no', header: 'Invoice', render: (r) => <Link className="text-primary font-medium" to={`/sales/${r.sale_id}`}>{r.invoice_no}</Link> },
        { key: 'sale_date', header: 'Date', render: (r) => fmtDate(r.sale_date) }, { key: 'customer_name', header: 'Customer' },
        { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.brand}</span></> },
        { key: 'stock_location', header: 'From', render: (r) => (r.stock_location === 'shop' ? 'Shop' : 'Godown') },
        { key: 'quantity', header: 'Qty', align: 'right' }, { key: 'net_amount', header: 'Revenue', align: 'right', render: (r) => fmtMoney(r.net_amount) },
        { key: 'profit', header: 'Profit', align: 'right', render: (r) => fmtMoney(r.profit) },
        { key: 'status', header: '', render: (r) => (r.status === 'cancelled' ? <StatusBadge status="cancelled" /> : null) }]} />
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}

export default function PartnerDetailPage() {
  const { id } = useParams();
  const [tab, setTab] = useState('stock');
  const [range, setRange] = useState({ range: 'this_month' });
  const lookups = useLookups();
  const state = useInventoryList({ partnerId: id });
  const sum = useFetch(() => getPartnerSummary(id, range.range === 'custom' ? { range: 'custom', from: range.from, to: range.to } : { range: range.range }), [id, range.range, range.from, range.to], { enabled: range.range !== 'custom' || (!!range.from && !!range.to) });
  const [modal, setModal] = useState(null);
  const done = () => { setModal(null); state.reload(); sum.reload(); };
  if (sum.error) return <ErrorState message={sum.error} onRetry={sum.reload} />;
  const s = sum.data;
  return (
    <>
      <PageHeader title={s?.partner.name || 'Partner'} description="Partner-wise stock, sales and profit. Internal only — never shown to customers."
        actions={<><Link to="/partners" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Partners</Link><DateRangeFilter value={range} onChange={setRange} ranges={[{ value: 'this_month', label: 'This month' }, { value: 'last_30_days', label: 'Last 30 days' }, { value: 'prev_month', label: 'Previous month' }, { value: 'this_year', label: 'This year' }, { value: 'custom', label: 'Custom range' }]} /></>} />
      {s && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
          <KpiCard label="Available units" value={fmtNum(s.stock?.total_qty)} hint={`Shop ${fmtNum(s.stock?.shop_qty)} · Godown ${fmtNum(s.stock?.godown_qty)}`} />
          <KpiCard label="Stock value (cost)" value={fmtMoney(s.stock?.stock_value_cost)} hint={`At rate ${fmtMoney(s.stock?.stock_value_rate)}`} />
          <KpiCard label="Sales in period" value={fmtMoney(s.sales.revenue)} hint={`${fmtNum(s.sales.units)} units · ${s.sales.invoices} invoices`} tone="success" />
          <KpiCard label="Profit in period" value={fmtMoney(s.sales.profit)} hint={`Cost of goods ${fmtMoney(s.sales.cogs)}`} tone={s.sales.profit < 0 ? 'danger' : 'success'} />
        </div>)}
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'stock', label: 'Stock' }, { value: 'sales', label: 'Sales history' }, { value: 'history', label: 'Stock history' }]} /></div>
        {tab === 'stock' && (<>
          <InventoryFilters state={state} lookups={lookups} showPartner={false} />
          <InventoryTable rows={state.rows} term={state.dq} loading={state.loading} error={state.error} onRetry={state.reload}
            actions={(r) => (<>
              <button className="btn-icon" title="Stock in / out / adjust" aria-label="Adjust stock" onClick={() => setModal({ type: 'adjust', line: r })}><PackagePlus className="h-4 w-4" /></button>
              <button className="btn-icon" title="Transfer between shop and godown" aria-label="Transfer stock" onClick={() => setModal({ type: 'transfer', line: r })}><ArrowLeftRight className="h-4 w-4" /></button>
              <button className="btn-icon" title="Edit rate, cost, locations" aria-label="Edit" onClick={() => setModal({ type: 'edit', line: r })}><Pencil className="h-4 w-4" /></button></>)} />
          <Pagination meta={state.meta} onPage={state.setPage} />
        </>)}
        {tab === 'sales' && <SalesHistory id={id} range={range} />}
        {tab === 'history' && <MovementsTable fixed={{ partnerId: id }} />}
      </div>
      {modal?.type === 'adjust' && <StockAdjustModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'transfer' && <TransferModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'edit' && <EditLineModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}
