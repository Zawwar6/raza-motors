import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get } from '../../../lib/api.js';
import CustomerFormModal from '../components/CustomerFormModal.jsx';
import { fmtDate, fmtMoney } from '../../../utils/format.jsx';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const { data: c, loading, error, reload } = useFetch(() => get(`/customers/${id}`), [id]);
  const [tab, setTab] = useState('invoices'); const [edit, setEdit] = useState(false);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !c) return <LoadingSpinner />;
  return (
    <>
      <PageHeader title={c.name} description={[c.phone, c.email, c.address].filter(Boolean).join(' · ') || 'No contact details'}
        actions={<><Link to="/customers" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Customers</Link>{!c.is_walk_in && <button className="btn-secondary" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />Edit</button>}</>} />
      <div className="grid sm:grid-cols-3 gap-4 mb-5">
        <KpiCard label="Total purchases" value={fmtMoney(c.total_purchases)} hint={`${c.invoice_count} invoices`} />
        <KpiCard label="Outstanding balance" value={fmtMoney(c.outstanding_balance)} tone={c.outstanding_balance > 0 ? 'warning' : 'neutral'} />
        <div className="card card-pad"><p className="text-[13px] text-ink-muted">Notes</p><p className="mt-1">{c.notes || '—'}</p></div>
      </div>
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'invoices', label: 'Invoice history' }, { value: 'items', label: 'Purchase history' }]} /></div>
        {tab === 'invoices' ? (
          <DataTable rows={c.invoices} columns={[
            { key: 'invoice_no', header: 'Invoice', render: (r) => <Link className="text-primary font-medium" to={`/billing/${r.id}`}>{r.invoice_no}</Link> },
            { key: 'sale_date', header: 'Date', render: (r) => fmtDate(r.sale_date) }, { key: 'total', header: 'Total', align: 'right', render: (r) => fmtMoney(r.total) },
            { key: 'amount_paid', header: 'Paid', align: 'right', render: (r) => fmtMoney(r.amount_paid) }, { key: 'balance', header: 'Balance', align: 'right', render: (r) => (r.status === 'cancelled' ? '—' : fmtMoney(r.balance)) },
            { key: 'p', header: 'Status', render: (r) => <StatusBadge status={r.status === 'cancelled' ? 'cancelled' : r.payment_status} /> }]} />
        ) : (
          <DataTable rows={c.purchases} rowKey={(r) => r.invoice_no + r.item_code + r.quantity + r.unit_price} columns={[
            { key: 'sale_date', header: 'Date', render: (r) => fmtDate(r.sale_date) }, { key: 'invoice_no', header: 'Invoice' },
            { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{[r.description, r.brand].filter(Boolean).join(' · ')}</span></> },
            { key: 'quantity', header: 'Qty', align: 'right' }, { key: 'unit_price', header: 'Unit price', align: 'right', render: (r) => fmtMoney(r.unit_price) },
            { key: 'line_total', header: 'Total', align: 'right', render: (r) => fmtMoney(r.line_total) }]} />)}
      </div>
      {edit && <CustomerFormModal customer={c} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload(); }} />}
    </>
  );
}
