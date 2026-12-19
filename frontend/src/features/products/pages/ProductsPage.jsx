import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import { useInventoryList } from '../../inventory/hooks/useInventoryList.js';
import { useLookups } from '../../inventory/hooks/useLookups.js';
import InventoryFilters from '../../inventory/components/InventoryFilters.jsx';
import InventoryTable from '../../inventory/components/InventoryTable.jsx';
import ProductFormModal from '../components/ProductFormModal.jsx';
import ProductEditModal from '../components/ProductEditModal.jsx';
import { deleteProduct, getProduct } from '../services/productService.js';
import { errorMessage } from '../../../lib/api.js';

export default function ProductsPage() {
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const lookups = useLookups();
  const state = useInventoryList();
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (sp.get('add')) { setModal({ type: 'add' }); const n = new URLSearchParams(sp); n.delete('add'); setSp(n, { replace: true }); } }, []); // eslint-disable-line

  const openEdit = async (r) => { try { setModal({ type: 'edit', product: (await getProduct(r.product_id)).data }); } catch (e) { toast.error(errorMessage(e)); } };
  const doDelete = async () => {
    setBusy(true);
    try { const r = await deleteProduct(modal.line.product_id); toast.success(r.data.archived ? 'Product archived (it has history)' : 'Product deleted'); setModal(null); state.reload(); lookups.reload(); }
    catch (e) { toast.error(errorMessage(e)); setModal(null); } finally { setBusy(false); }
  };
  const done = () => { setModal(null); state.reload(); lookups.reload(); };
  return (
    <>
      <PageHeader title="Products" description="Manage product details. The same item code can exist under several brands, types and partners — nothing is merged automatically."
        actions={<button className="btn-primary" onClick={() => setModal({ type: 'add' })}><Plus className="h-4 w-4" />Add product</button>} />
      <div className="card overflow-hidden">
        <InventoryFilters state={state} lookups={lookups} />
        <InventoryTable rows={state.rows} term={state.dq} loading={state.loading} error={state.error} onRetry={state.reload}
          onRowClick={(r) => nav(`/products/${r.product_id}`)}
          actions={(r) => (<>
            <Link className="btn-icon" to={`/products/${r.product_id}`} aria-label="Details"><Eye className="h-4 w-4" /></Link>
            <button className="btn-icon" aria-label="Edit product" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></button>
            <button className="btn-icon hover:!text-danger" aria-label="Delete product" onClick={() => setModal({ type: 'delete', line: r })}><Trash2 className="h-4 w-4" /></button></>)} />
        <Pagination meta={state.meta} onPage={state.setPage} />
      </div>
      {modal?.type === 'add' && <ProductFormModal lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'edit' && <ProductEditModal product={modal.product} onClose={() => setModal(null)} onDone={done} />}
      
<ConfirmDialog
  open={modal?.type === 'delete'}
  danger
  busy={busy}
  title="Delete product?"
  confirmLabel="Delete product"
  onCancel={() => setModal(null)}
  onConfirm={doDelete}
  message={
    modal?.line
      ? `“${modal.line.item_code} · ${modal.line.brand || 'no brand'}” and its stock across ALL partners, including shop and godown quantities, will be permanently deleted if it has no sales or stock history. Products with history will be archived instead.`
      : ''
  }
/>

    </>
  );
}
