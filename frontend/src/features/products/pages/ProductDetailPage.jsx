import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import StockBuckets from '../../../components/common/StockBuckets.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { useLookups } from '../../inventory/hooks/useLookups.js';
import { deleteLine } from '../../inventory/services/inventoryService.js';
import StockAdjustModal from '../../inventory/components/StockAdjustModal.jsx';
import TransferModal from '../../inventory/components/TransferModal.jsx';
import EditLineModal from '../../inventory/components/EditLineModal.jsx';
import MovementsTable from '../../inventory/components/MovementsTable.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';
import ProductEditModal from '../components/ProductEditModal.jsx';
import { getProduct, deleteProduct } from '../services/productService.js';
import { fmtMoney, fmtNum } from '../../../utils/format.jsx';
import { errorMessage } from '../../../lib/api.js';

const Info = ({ label, value }) => <div><p className="text-xs text-ink-muted">{label}</p><p className="font-medium">{value || '—'}</p></div>;

export default function ProductDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const lookups = useLookups();
  const { data: p, loading, error, reload } = useFetch(() => getProduct(id), [id]);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const done = () => { setModal(null); reload(); lookups.reload(); };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !p) return <LoadingSpinner />;
  const lines = p.inventory;
  const totalQty = lines.reduce((a, l) => a + l.total_qty, 0);
  const del = async () => {
    setBusy(true);
    try {
      if (modal.type === 'delProduct') { const r = await deleteProduct(id); toast.success(r.data.archived ? 'Product archived' : 'Product deleted'); nav('/products'); }
      else { const r = await deleteLine(modal.line.inventory_id); toast.success(r.data.archived ? 'Record archived' : 'Record removed'); done(); }
    } catch (e) { toast.error(errorMessage(e)); setModal(null); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title={`${p.item_code}${p.brand ? ` · ${p.brand}` : ''}`} description={p.description || 'Product details'}
        actions={<>
          <Link to="/products" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Back</Link>
          <button className="btn-secondary" onClick={() => setModal({ type: 'editProduct' })}><Pencil className="h-4 w-4" />Edit</button>
          <button className="btn-secondary hover:!text-danger" onClick={() => setModal({ type: 'delProduct' })}><Trash2 className="h-4 w-4" />Delete</button>
          <button className="btn-primary" onClick={() => setModal({ type: 'addLine' })}><Plus className="h-4 w-4" />Add partner stock</button></>} />
      {!p.is_active && <div className="mb-4 rounded-lg bg-warning-soft text-warning px-4 py-2.5">This product is archived and cannot be sold.</div>}
      <div className="grid md:grid-cols-3 gap-4 mb-5">
        <div className="card card-pad md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Info label="Item code" value={p.item_code} /><Info label="Brand" value={p.brand} /><Info label="Type" value={p.type} /><Info label="Genuine type & number" value={p.gen_number} />
          <Info label="ID" value={p.size_id} /><Info label="OD" value={p.size_od} /><Info label="WT" value={p.size_wt} /><Info label="TH" value={p.size_th} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-1 gap-4">
          <KpiCard label="Total in stock" value={`${fmtNum(totalQty)} units`} hint={`${lines.length} partner record(s)`} />
          <KpiCard label="Sold (all time)" value={`${fmtNum(p.sold.units)} units`} hint={`Revenue ${fmtMoney(p.sold.revenue)}`} tone="success" />
        </div>
      </div>
      <div className="card overflow-hidden mb-5">
        <div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Partner stock records</h3></div>
        <DataTable rows={lines} rowKey="inventory_id" columns={[
          { key: 'partner_name', header: 'Partner', render: (r) => <b>{r.partner_name}</b> },
          { key: 'part2', header: 'PART2' },
          { key: 'rate', header: 'Rate', align: 'right', render: (r) => fmtMoney(r.rate) }, { key: 'cost', header: 'Cost', align: 'right', render: (r) => fmtMoney(r.cost) },
          { key: 'stock', header: 'Stock', render: (r) => <StockBuckets shop={r.shop_qty} godown={r.godown_qty} min={r.min_stock} /> },
          { key: 'loc', header: 'Location', render: (r) => `Shop ${r.shop_location || '—'} · Godown ${r.godown_location || '—'}` },
          { key: 'vendor_name', header: 'Vendor' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={!r.is_active ? 'inactive' : r.total_qty === 0 ? 'out' : r.total_qty <= r.min_stock ? 'low' : 'ok'} /> },
          { key: 'actions', header: '', align: 'right', render: (r) => (
            <div className="flex justify-end gap-1">
              <button className="btn-ghost btn-sm" onClick={() => setModal({ type: 'adjust', line: r })}><PackagePlus className="h-4 w-4" />Stock</button>
              <button className="btn-ghost btn-sm" onClick={() => setModal({ type: 'transfer', line: r })}><ArrowLeftRight className="h-4 w-4" />Move</button>
              <button className="btn-icon" aria-label="Edit" onClick={() => setModal({ type: 'edit', line: r })}><Pencil className="h-4 w-4" /></button>
              <button className="btn-icon hover:!text-danger" aria-label="Remove" onClick={() => setModal({ type: 'delLine', line: r })}><Trash2 className="h-4 w-4" /></button>
            </div>) }]} />
      </div>
      <div className="card overflow-hidden"><div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Stock history</h3></div><MovementsTable fixed={{ productId: id }} showFilters={false} /></div>

      {modal?.type === 'adjust' && <StockAdjustModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'transfer' && <TransferModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'edit' && <EditLineModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'addLine' && <ProductFormModal mode="line" productId={id} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'editProduct' && <ProductEditModal product={p} onClose={() => setModal(null)} onDone={done} />}
      <ConfirmDialog open={modal?.type === 'delProduct' || modal?.type === 'delLine'} danger busy={busy} onCancel={() => setModal(null)} onConfirm={del}
        title={modal?.type === 'delProduct' ? 'Delete this product?' : 'Remove this stock record?'} confirmLabel="Delete"
        message="Anything with stock left is blocked. Records that appear on past invoices or stock history are archived rather than deleted, so reports and invoices never change." />
    </>
  );
}
