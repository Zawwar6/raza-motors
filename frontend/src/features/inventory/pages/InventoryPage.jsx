import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, PackagePlus, Pencil, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { useInventoryList } from '../hooks/useInventoryList.js';
import { useLookups } from '../hooks/useLookups.js';
import { getSummary } from '../services/inventoryService.js';
import InventoryFilters from '../components/InventoryFilters.jsx';
import InventoryTable from '../components/InventoryTable.jsx';
import StockAdjustModal from '../components/StockAdjustModal.jsx';
import TransferModal from '../components/TransferModal.jsx';
import EditLineModal from '../components/EditLineModal.jsx';
import MovementsTable from '../components/MovementsTable.jsx';
import { fmtMoney, fmtNum } from '../../../utils/format.jsx';

export default function InventoryPage() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'movements' ? 'movements' : 'stock';
  const lookups = useLookups();
  const state = useInventoryList();
  const summary = useFetch(getSummary, []);
  const [modal, setModal] = useState(null);
  const done = () => { setModal(null); state.reload(); summary.reload(); lookups.reload(); };
  const s = summary.data;
  return (
    <>
      <PageHeader title="Inventory" description="One centralized stock list: every partner, brand and type variation, with shop and godown stock kept separate."
        actions={<><Link to="/import" className="btn-secondary"><Upload className="h-4 w-4" />Import Excel</Link><Link to="/products?add=1" className="btn-primary"><PackagePlus className="h-4 w-4" />Add product</Link></>} />
      {s && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
          <KpiCard label="Stock lines" value={fmtNum(s.lines)} />
          <KpiCard label="Units (shop · godown)" value={fmtNum(s.total_qty)} hint={`${fmtNum(s.shop_qty)} shop · ${fmtNum(s.godown_qty)} godown`} />
          <KpiCard label="Stock value at cost" value={fmtMoney(s.stock_value_cost)} hint={`At selling rate: ${fmtMoney(s.stock_value_rate)}`} />
          <KpiCard label="Low stock lines" value={fmtNum(s.low_stock)} tone={s.low_stock ? 'warning' : 'neutral'} />
        </div>)}
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={tab} onChange={(v) => setSp(v === 'movements' ? { tab: v } : {})} tabs={[{ value: 'stock', label: 'Stock' }, { value: 'movements', label: 'Stock movements' }]} /></div>
        {tab === 'stock' ? (
          <>
            <InventoryFilters state={state} lookups={lookups} />
            <InventoryTable rows={state.rows} term={state.dq} loading={state.loading} error={state.error} onRetry={state.reload}
              actions={(r) => (<>
                <button className="btn-icon" title="Stock in / out / adjust" aria-label="Adjust stock" onClick={() => setModal({ type: 'adjust', line: r })}><PackagePlus className="h-4 w-4" /></button>
                <button className="btn-icon" title="Transfer between shop and godown" aria-label="Transfer stock" onClick={() => setModal({ type: 'transfer', line: r })}><ArrowLeftRight className="h-4 w-4" /></button>
                <button className="btn-icon" title="Edit rate, cost, locations" aria-label="Edit" onClick={() => setModal({ type: 'edit', line: r })}><Pencil className="h-4 w-4" /></button></>)} />
            <Pagination meta={state.meta} onPage={state.setPage} />
          </>
        ) : <MovementsTable />}
      </div>
      {modal?.type === 'adjust' && <StockAdjustModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'transfer' && <TransferModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'edit' && <EditLineModal line={modal.line} lookups={lookups} onClose={() => setModal(null)} onDone={done} />}
    </>
  );
}
