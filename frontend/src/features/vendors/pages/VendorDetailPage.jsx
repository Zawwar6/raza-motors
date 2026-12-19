import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import StockBuckets from '../../../components/common/StockBuckets.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get } from '../../../lib/api.js';
import VendorFormModal from '../components/VendorFormModal.jsx';
import { fmtDateTime, fmtMoney } from '../../../utils/format.jsx';

export default function VendorDetailPage() {
  const { id } = useParams();
  const { data: v, loading, error, reload } = useFetch(() => get(`/vendors/${id}`), [id]);
  const [tab, setTab] = useState('products'); const [edit, setEdit] = useState(false);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !v) return <LoadingSpinner />;
  return (
    <>
      <PageHeader title={v.name} description={[v.contact_person, v.phone, v.email, v.address].filter(Boolean).join(' · ') || 'No contact details'}
        actions={<><Link to="/vendors" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Vendors</Link><button className="btn-secondary" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />Edit</button></>} />
      {v.notes && <div className="card card-pad mb-5"><p className="text-xs text-ink-muted">Notes</p><p>{v.notes}</p></div>}
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'products', label: `Products (${v.products.length})` }, { value: 'purchases', label: `Purchase records (${v.purchases.length})` }]} /></div>
        {tab === 'products' ? (
          <DataTable rows={v.products} rowKey="inventory_id" columns={[
            { key: 'item_code', header: 'Item', render: (r) => <Link to={`/products/${r.product_id}`} className="text-primary font-semibold">{r.item_code}</Link> },
            { key: 'description', header: 'Description' }, { key: 'brand', header: 'Brand' }, { key: 'partner_name', header: 'Partner' },
            { key: 'cost', header: 'Cost', align: 'right', render: (r) => fmtMoney(r.cost) }, { key: 's', header: 'Stock', render: (r) => <StockBuckets shop={r.shop_qty} godown={r.godown_qty} min={r.min_stock} /> }]} />
        ) : (
          <DataTable rows={v.purchases} rowKey={(r) => r.created_at + r.item_code + r.quantity} columns={[
            { key: 'created_at', header: 'Date', render: (r) => fmtDateTime(r.created_at) },
            { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{r.description}</span></> }, { key: 'partner_name', header: 'Partner' },
            { key: 'location_type', header: 'Into', render: (r) => (r.location_type === 'shop' ? 'Shop' : 'Godown') }, { key: 'quantity', header: 'Qty', align: 'right' },
            { key: 'note', header: 'Note' }]} />)}
      </div>
      {edit && <VendorFormModal vendor={v} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload(); }} />}
    </>
  );
}
