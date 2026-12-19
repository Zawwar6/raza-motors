import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { listPartners, createPartner } from '../services/partnerService.js';
import { fmtMoney, fmtNum } from '../../../utils/format.jsx';
import { errorMessage } from '../../../lib/api.js';

export default function PartnersPage() {
  const { data, loading, error, reload } = useFetch(listPartners, []);
  const [adding, setAdding] = useState(false); const [busy, setBusy] = useState(false);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const add = async (v) => { setBusy(true); try { await createPartner(v); toast.success('Partner added'); setAdding(false); reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader title="Partners" description="Each partner's stock is tracked separately, inside one shared inventory system."
        actions={<button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add partner</button>} />
      {loading && !data ? <LoadingSpinner /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.map((p) => (
            <Link key={p.id} to={`/partners/${p.id}`} className="card card-pad hover:border-primary/50 transition-colors group">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3"><span className="h-10 w-10 rounded-full bg-primary-soft text-primary font-semibold flex items-center justify-center">{p.name[0]}</span>
                  <div><p className="font-semibold text-base">{p.name}</p><p className="text-xs text-ink-muted">{fmtNum(p.stock_lines)} stock lines</p></div></div>
                {!p.is_active ? <StatusBadge status="inactive" /> : <ArrowRight className="h-4 w-4 text-ink-faint group-hover:text-primary" />}
              </div>
              <dl className="grid grid-cols-2 gap-3 mt-4">
                {[['Available units', fmtNum(p.total_qty)], ['Stock value (cost)', fmtMoney(p.stock_value_cost)], ['Shop units', fmtNum(p.shop_qty)], ['Godown units', fmtNum(p.godown_qty)]].map(([l, v]) => (
                  <div key={l}><dt className="text-xs text-ink-muted">{l}</dt><dd className="font-semibold tnum">{v}</dd></div>))}
              </dl>
              {p.low_stock > 0 && <p className="mt-3 text-xs text-warning font-medium">{p.low_stock} low-stock line(s)</p>}
            </Link>))}
        </div>)}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add partner" size="sm">
        <EntityForm fields={[{ name: 'name', label: 'Partner name', required: true }]} schema={z.object({ name: z.string().trim().min(1, 'Name is required') })} defaultValues={{ name: '' }} onSubmit={add} onCancel={() => setAdding(false)} busy={busy} />
      </Modal>
    </>
  );
}
