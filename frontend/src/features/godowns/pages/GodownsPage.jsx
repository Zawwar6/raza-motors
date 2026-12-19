import { useState } from 'react';
import { ArrowLeftRight, PackagePlus, Plus, Warehouse } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { useLookups } from '../../inventory/hooks/useLookups.js';
import MovementsTable from '../../inventory/components/MovementsTable.jsx';
import StockAdjustModal from '../../inventory/components/StockAdjustModal.jsx';
import TransferModal from '../../inventory/components/TransferModal.jsx';
import { Highlight, fmtMoney, fmtNum } from '../../../utils/format.jsx';
import { listGodowns, createGodown, godownInventory } from '../services/godownService.js';
import { errorMessage } from '../../../lib/api.js';

export default function GodownsPage() {
  const [tab, setTab] = useState('stock');
  const lookups = useLookups();
  const godowns = useFetch(listGodowns, []);
  const [q, setQ] = useState(''); const [partnerId, setPartnerId] = useState(''); const [godownId, setGodownId] = useState(''); const [location, setLocation] = useState(''); const [inStock, setInStock] = useState(true); const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const reset = (fn) => (v) => { fn(v); setPage(1); };
  const { data, meta, loading, error, reload } = useFetch(() => godownInventory({ q: dq, partnerId, godownId, location, inStock, page, limit: 25 }), [dq, partnerId, godownId, location, inStock, page]);
  const [modal, setModal] = useState(null); const [busy, setBusy] = useState(false);
  const done = () => { setModal(null); reload(); godowns.reload(); lookups.reload(); };
  const addGodown = async (v) => { setBusy(true); try { await createGodown(v); toast.success('Godown added'); setModal(null); godowns.reload(); lookups.reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } };
  const asLine = (r) => ({ ...r, inventory_id: r.inventory_id, godown_id: r.godown_id, min_stock: 0, vendor_id: null });
  return (
    <>
      <PageHeader title="Godowns" description="Godown stock is a separate bucket from shop stock. It only changes through stock-in, stock-out, adjustments or explicit transfers."
        actions={<button className="btn-secondary" onClick={() => setModal({ type: 'godown' })}><Plus className="h-4 w-4" />Add godown</button>} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        {(godowns.data || []).map((g) => <KpiCard key={g.id} icon={Warehouse} label={g.name} value={`${fmtNum(g.total_qty)} units`} hint={`${g.stock_lines} stocked lines`} tone={g.is_active ? 'primary' : 'neutral'} />)}
      </div>
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'stock', label: 'Godown stock' }, { value: 'history', label: 'Movement history' }]} /></div>
        {tab === 'stock' ? (<>
          <div className="p-4 grid gap-2 md:grid-cols-[1fr_160px_160px_160px_auto] border-b border-line">
            <SearchInput value={q} onChange={reset(setQ)} placeholder="Item code, genuine no. or PART2" />
            <select className="input" value={godownId} onChange={(e) => reset(setGodownId)(e.target.value)} aria-label="Godown"><option value="">All godowns</option>{lookups.godowns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <select className="input" value={partnerId} onChange={(e) => reset(setPartnerId)(e.target.value)} aria-label="Partner"><option value="">All partners</option>{lookups.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <input className="input" placeholder="Location" value={location} onChange={(e) => reset(setLocation)(e.target.value)} list="gl" aria-label="Location" /><datalist id="gl">{lookups.locations.map((l) => <option key={l} value={l} />)}</datalist>
            <label className="flex items-center gap-2 text-[13px] px-2"><input type="checkbox" className="h-4 w-4 rounded" checked={inStock} onChange={(e) => reset(setInStock)(e.target.checked)} />In stock only</label>
          </div>
          <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} columns={[
            { key: 'item_code', header: 'Item code', render: (r) => <b><Highlight text={r.item_code} term={dq} /></b> },
            { key: 'description', header: 'Description' }, { key: 'brand', header: 'Brand' }, { key: 'type', header: 'Type' },
            { key: 'gen_number', header: 'Genuine no.', render: (r) => <Highlight text={r.gen_number} term={dq} /> },
            { key: 'partner_name', header: 'Partner', render: (r) => <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium">{r.partner_name}</span> },
            { key: 'godown_name', header: 'Godown' }, { key: 'godown_location', header: 'Location', render: (r) => <b>{r.godown_location || '—'}</b> },
            { key: 'godown_qty', header: 'Godown qty', align: 'right', render: (r) => <b>{fmtNum(r.godown_qty)}</b> },
            { key: 'shop_qty', header: 'Shop qty', align: 'right' }, { key: 'value', header: 'Value (cost)', align: 'right', render: (r) => fmtMoney(r.stock_value_cost) },
            { key: 'a', header: '', align: 'right', render: (r) => (<div className="flex justify-end gap-1">
              <button className="btn-ghost btn-sm" onClick={() => setModal({ type: 'adjust', line: asLine(r) })}><PackagePlus className="h-4 w-4" />Stock</button>
              <button className="btn-ghost btn-sm" onClick={() => setModal({ type: 'transfer', line: asLine(r) })}><ArrowLeftRight className="h-4 w-4" />Move</button></div>) }]} />
          <Pagination meta={meta} onPage={setPage} />
        </>) : <MovementsTable fixed={{ location: 'godown' }} />}
      </div>
      {modal?.type === 'adjust' && <StockAdjustModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'transfer' && <TransferModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      <Modal open={modal?.type === 'godown'} onClose={() => setModal(null)} title="Add godown" size="sm">
        <EntityForm fields={[{ name: 'name', label: 'Godown name', required: true }, { name: 'address', label: 'Address' }]} schema={z.object({ name: z.string().trim().min(1, 'Name is required'), address: z.string().optional() })}
          defaultValues={{ name: '', address: '' }} onSubmit={addGodown} onCancel={() => setModal(null)} busy={busy} />
      </Modal>
    </>
  );
}
