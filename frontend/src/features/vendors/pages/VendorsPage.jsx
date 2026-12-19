import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { get, del, errorMessage } from '../../../lib/api.js';
import VendorFormModal from '../components/VendorFormModal.jsx';
import { fmtNum } from '../../../utils/format.jsx';

export default function VendorsPage() {
  const nav = useNavigate();
  const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [modal, setModal] = useState(null); const [busy, setBusy] = useState(false);
  const dq = useDebounce(q);
  const { data, meta, loading, error, reload } = useFetch(() => get('/vendors', { q: dq, page, limit: 25 }), [dq, page]);
  const remove = async () => {
    setBusy(true);
    try { const r = await del(`/vendors/${modal.vendor.id}`); toast.success(r.data.archived ? 'Vendor archived (linked to stock history)' : 'Vendor deleted'); setModal(null); reload(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Vendors" description="Suppliers linked to stock lines and stock-in entries."
        actions={<button className="btn-primary" onClick={() => setModal({ type: 'form' })}><Plus className="h-4 w-4" />Add vendor</button>} />
      <div className="card overflow-hidden">
        <div className="p-4 border-b border-line"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search vendor, contact or phone" /></div>
        <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} onRowClick={(r) => nav(`/vendors/${r.id}`)} columns={[
          { key: 'name', header: 'Vendor', render: (r) => <b>{r.name}</b> }, { key: 'contact_person', header: 'Contact' }, { key: 'phone', header: 'Phone' }, { key: 'email', header: 'Email' },
          { key: 'product_count', header: 'Stock lines', align: 'right' }, { key: 'units_supplied', header: 'Units supplied', align: 'right', render: (r) => fmtNum(r.units_supplied) },
          { key: 'a', header: '', align: 'right', render: (r) => (<div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <button className="btn-icon" aria-label="Edit" onClick={() => setModal({ type: 'form', vendor: r })}><Pencil className="h-4 w-4" /></button>
            <button className="btn-icon hover:!text-danger" aria-label="Delete" onClick={() => setModal({ type: 'del', vendor: r })}><Trash2 className="h-4 w-4" /></button></div>) }]} />
        <Pagination meta={meta} onPage={setPage} />
      </div>
      {modal?.type === 'form' && <VendorFormModal vendor={modal.vendor} onClose={() => setModal(null)} onDone={() => { setModal(null); reload(); }} />}
      <ConfirmDialog open={modal?.type === 'del'} danger busy={busy} title="Delete vendor?" confirmLabel="Delete" onCancel={() => setModal(null)} onConfirm={remove}
        message={`“${modal?.vendor?.name}” will be deleted. If it is linked to stock lines or purchase history it is archived instead, so no history is lost.`} />
    </>
  );
}
