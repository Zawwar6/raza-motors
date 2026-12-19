import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { get } from '../../../lib/api.js';
import CustomerFormModal from '../components/CustomerFormModal.jsx';
import { fmtDate, fmtMoney } from '../../../utils/format.jsx';

export default function CustomersPage() {
  const nav = useNavigate();
  const [q, setQ] = useState(''); const [withBalance, setWithBalance] = useState(false); const [page, setPage] = useState(1); const [modal, setModal] = useState(null);
  const dq = useDebounce(q);
  const { data, meta, loading, error, reload } = useFetch(() => get('/customers', { q: dq, withBalance: withBalance || undefined, page, limit: 25 }), [dq, withBalance, page]);
  return (
    <>
      <PageHeader title="Customers" description="Walk-in sales do not need a customer record; use customers for credit and purchase history."
        actions={<button className="btn-primary" onClick={() => setModal({})}><Plus className="h-4 w-4" />Add customer</button>} />
      <div className="card overflow-hidden">
        <div className="p-4 flex flex-col sm:flex-row gap-3 border-b border-line">
          <SearchInput className="flex-1" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by name or phone" />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="h-4 w-4 rounded" checked={withBalance} onChange={(e) => { setWithBalance(e.target.checked); setPage(1); }} />With outstanding balance</label>
        </div>
        <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} onRowClick={(r) => nav(`/customers/${r.id}`)} columns={[
          { key: 'name', header: 'Customer', render: (r) => <b>{r.name}</b> }, { key: 'phone', header: 'Phone' }, { key: 'address', header: 'Address' },
          { key: 'invoice_count', header: 'Invoices', align: 'right' }, { key: 'last_sale', header: 'Last purchase', render: (r) => fmtDate(r.last_sale) },
          { key: 'total_purchases', header: 'Total purchases', align: 'right', render: (r) => fmtMoney(r.total_purchases) },
          { key: 'outstanding_balance', header: 'Outstanding', align: 'right', render: (r) => <span className={r.outstanding_balance > 0 ? 'font-semibold text-warning' : ''}>{fmtMoney(r.outstanding_balance)}</span> },
          { key: 'a', header: '', align: 'right', render: (r) => <button className="btn-icon" aria-label="Edit" onClick={(e) => { e.stopPropagation(); setModal(r); }}><Pencil className="h-4 w-4" /></button> }]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {modal && <CustomerFormModal customer={modal.id ? modal : undefined} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />}
    </>
  );
}
