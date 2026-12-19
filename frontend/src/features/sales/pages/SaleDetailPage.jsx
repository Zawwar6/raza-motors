import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Banknote, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import Modal from '../../../components/common/Modal.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { getSale, cancelSale, addPayment, getSettings } from '../services/salesService.js';
import { fmtDate, fmtDateTime, fmtMoney } from '../../../utils/format.jsx';
import { errorMessage } from '../../../lib/api.js';

export default function SaleDetailPage() {
  const { id } = useParams();
  const { data: s, loading, error, reload } = useFetch(() => getSale(id), [id]);
  const settings = useFetch(getSettings, []);
  const [modal, setModal] = useState(null);
  const [reason, setReason] = useState('');
  const [pay, setPay] = useState({ amount: '', method: 'Cash', reference: '' });
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !s) return <LoadingSpinner />;
  const cancelled = s.status === 'cancelled';
  const cogs = s.items.reduce((a, i) => a + i.quantity * i.unit_cost, 0);
  const methods = settings.data?.payment_methods || ['Cash', 'Bank Transfer'];

  const doCancel = async () => {
    setBusy(true);
    try { await cancelSale(id, reason); toast.success('Invoice cancelled and stock restored'); setModal(null); reload(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const doPay = async () => {
    const amount = Number(pay.amount);
    if (!(amount > 0)) return toast.error('Enter an amount greater than zero');
    setBusy(true);
    try { await addPayment(id, { amount, method: pay.method, reference: pay.reference || undefined }); toast.success('Payment recorded'); setModal(null); setPay({ amount: '', method: 'Cash', reference: '' }); reload(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title={`Sale ${s.invoice_no}`} description={`${fmtDate(s.sale_date)} · ${s.customer_name}`}
        actions={<>
          <Link to="/sales" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Back</Link>
          <Link to={`/billing/${id}`} className="btn-secondary"><Printer className="h-4 w-4" />Invoice / print</Link>
          {!cancelled && s.balance > 0 && <button className="btn-secondary" onClick={() => setModal('pay')}><Banknote className="h-4 w-4" />Add payment</button>}
          {!cancelled && <button className="btn-danger" onClick={() => setModal('cancel')}><Ban className="h-4 w-4" />Cancel sale</button>}</>} />
      {cancelled && <div className="mb-4 rounded-lg bg-slate-100 px-4 py-2.5"><b>Cancelled</b> {fmtDateTime(s.cancelled_at)}{s.cancel_reason ? ` — ${s.cancel_reason}` : ''}. Stock was returned to the original partner and bucket.</div>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard label="Grand total" value={fmtMoney(s.total)} hint={`Subtotal ${fmtMoney(s.subtotal)} · discount ${fmtMoney(s.discount)}`} />
        <KpiCard label="Paid" value={fmtMoney(cancelled ? 0 : s.amount_paid)} tone="success" />
        <KpiCard label="Balance" value={fmtMoney(cancelled ? 0 : s.balance)} tone={s.balance > 0 && !cancelled ? 'warning' : 'neutral'} hint={cancelled ? 'Cancelled' : s.payment_status} />
        <KpiCard label="Gross profit" value={fmtMoney(s.total - cogs)} hint={`Cost of goods ${fmtMoney(cogs)}`} tone="success" />
      </div>
      <div className="card overflow-hidden mb-5">
        <div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Items <span className="text-xs font-normal text-ink-muted">· partner details are internal and never printed on the invoice</span></h3></div>
        <DataTable rows={s.items} columns={[
          { key: 'item_code', header: 'Item', render: (r) => <><b>{r.item_code}</b> <span className="text-ink-muted">{[r.description, r.brand, r.type].filter(Boolean).join(' · ')}</span></> },
          { key: 'partner_name', header: 'Partner (internal)', render: (r) => <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium">{r.partner_name}</span> },
          { key: 'source', header: 'Stock source', render: (r) => (r.stock_location === 'shop' ? 'Shop' : r.godown_name || 'Godown') },
          { key: 'quantity', header: 'Qty', align: 'right' },
          { key: 'unit_price', header: 'Unit price', align: 'right', render: (r) => fmtMoney(r.unit_price) },
          { key: 'unit_cost', header: 'Unit cost', align: 'right', render: (r) => fmtMoney(r.unit_cost) },
          { key: 'line_total', header: 'Line total', align: 'right', render: (r) => fmtMoney(r.line_total) },
          { key: 'profit', header: 'Profit', align: 'right', render: (r) => <span className={r.profit < 0 ? 'text-danger' : 'text-success'}>{fmtMoney(r.profit)}</span> }]} />
      </div>
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Payments</h3></div>
        <DataTable rows={s.payments} empty={<p className="p-6 text-center text-ink-muted">No payments recorded.</p>} columns={[
          { key: 'paid_at', header: 'Date', render: (r) => fmtDateTime(r.paid_at) }, { key: 'method', header: 'Method' }, { key: 'reference', header: 'Reference' },
          { key: 'amount', header: 'Amount', align: 'right', render: (r) => <span className={r.voided_at ? 'line-through text-ink-faint' : ''}>{fmtMoney(r.amount)}</span> },
          { key: 'v', header: '', render: (r) => (r.voided_at ? <StatusBadge status="cancelled">Voided</StatusBadge> : null) }]} />
      </div>
      <ConfirmDialog open={modal === 'cancel'} danger busy={busy} title="Cancel this sale?" confirmLabel="Cancel sale" onCancel={() => setModal(null)} onConfirm={doCancel}
        message="Every item goes back to the exact partner and stock bucket it was sold from, and recorded payments are voided. This cannot be undone.">
        <FormField className="mt-4" label="Reason (optional)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
      </ConfirmDialog>
      <Modal open={modal === 'pay'} onClose={() => setModal(null)} title="Add payment" subtitle={`Outstanding: ${fmtMoney(s.balance)}`} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setModal(null)}>Cancel</button><button className="btn-primary" onClick={doPay} disabled={busy}>{busy ? 'Saving…' : 'Record payment'}</button></>}>
        <div className="space-y-4">
          <FormField label="Amount" required><input className="input" type="number" min="0" step="0.01" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} autoFocus /></FormField>
          <FormField label="Method"><select className="input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{methods.map((m) => <option key={m}>{m}</option>)}</select></FormField>
          <FormField label="Reference"><input className="input" value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="Transaction / cheque no." /></FormField>
        </div>
      </Modal>
    </>
  );
}
