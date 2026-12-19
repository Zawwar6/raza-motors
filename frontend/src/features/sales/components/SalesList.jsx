import { useState } from 'react';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { listSales } from '../services/salesService.js';
import { fmtDate, fmtMoney } from '../../../utils/format.jsx';

/** Filterable invoice list used by both Sales and Billing screens. */
export default function SalesList({ onOpen, actions, fixed = {}, showTotals = true, listFn = listSales, showInvoiceType = false }) {
  const [q, setQ] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [status, setStatus] = useState(''); const [paymentStatus, setPaymentStatus] = useState(''); const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const reset = (fn) => (v) => { fn(v); setPage(1); };
  const { data, meta, loading, error, reload } = useFetch(() => listFn({ q: dq, from, to, status, paymentStatus, ...fixed, page, limit: 20 }), [dq, from, to, status, paymentStatus, page, JSON.stringify(fixed), listFn]);
  const t = meta?.totals;
  return (
    <div className="card overflow-hidden">
      <div className="p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_150px_150px_140px_140px] border-b border-line">
        <SearchInput value={q} onChange={reset(setQ)} placeholder="Invoice no. or customer name / phone" />
        <input type="date" className="input" value={from} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="From date" />
        <input type="date" className="input" value={to} onChange={(e) => reset(setTo)(e.target.value)} aria-label="To date" />
        <select className="input" value={status} onChange={(e) => reset(setStatus)(e.target.value)} aria-label="Status"><option value="">All invoices</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>
        <select className="input" value={paymentStatus} onChange={(e) => reset(setPaymentStatus)(e.target.value)} aria-label="Payment"><option value="">Any payment</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option></select>
      </div>
      {showTotals && t && (
        <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
          {[['Invoiced (completed)', t.total], ['Received', t.paid], ['Outstanding', t.balance]].map(([l, v]) => (
            <div key={l} className="py-2.5"><p className="text-xs text-ink-muted">{l}</p><p className="font-semibold tnum">{fmtMoney(v)}</p></div>))}
        </div>)}
      <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} onRowClick={onOpen} columns={[
        { key: 'invoice_no', header: 'Invoice', render: (r) => <span className="font-semibold text-primary">{r.invoice_no}</span> },
        ...(showInvoiceType ? [{ key: 'invoice_type', header: 'Type', render: (r) => r.invoice_type === 'retailer' ? 'Retailer' : 'Seller' }] : []),
        { key: 'sale_date', header: 'Date', render: (r) => fmtDate(r.sale_date) },
        { key: 'customer_name', header: 'Customer', render: (r) => <span className={r.is_walk_in ? 'text-ink-muted' : ''}>{r.customer_name}</span> },
        { key: 'item_count', header: 'Items', align: 'right' },
        { key: 'total', header: 'Total', align: 'right', render: (r) => <span className={r.status === 'cancelled' ? 'line-through text-ink-faint' : 'font-medium'}>{fmtMoney(r.total)}</span> },
        { key: 'amount_paid', header: 'Paid', align: 'right', render: (r) => fmtMoney(r.amount_paid) },
        { key: 'balance', header: 'Balance', align: 'right', render: (r) => (r.status === 'cancelled' ? '—' : fmtMoney(r.balance)) },
        { key: 'payment_status', header: 'Payment', render: (r) => (r.status === 'cancelled' ? <StatusBadge status="cancelled" /> : <StatusBadge status={r.payment_status} />) },
        ...(actions ? [{ key: 'a', header: '', align: 'right', render: (r) => <div onClick={(e) => e.stopPropagation()} className="flex justify-end gap-1">{actions(r)}</div> }] : [])]} />
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
