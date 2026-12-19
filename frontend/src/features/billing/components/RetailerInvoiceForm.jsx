import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import { createInvoice, updateRetailerInvoice } from '../services/billingService.js';
import { errorMessage } from '../../../lib/api.js';
import { fmtMoney, todayStr, uuid } from '../../../utils/format.jsx';

export default function RetailerInvoiceForm({ onBack, invoice }) {
  const navigate = useNavigate();
  const [date, setDate] = useState(invoice?.sale_date || todayStr());
  const [items, setItems] = useState(() => invoice
    ? invoice.items.map((item) => ({ id: uuid(), description: item.description, amount: String(item.amount) }))
    : [{ id: uuid(), description: '', amount: '' }]);
  const [busy, setBusy] = useState(false);
  const [draftKey] = useState(uuid);
  const total = useMemo(() => items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [items]);

  const updateItem = (id, patch) => setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  const save = async () => {
    if (busy) return;
    if (!items.length) return toast.error('Add at least one description and amount');
    const invalid = items.find((item) => !item.description.trim() || item.amount === '' || !Number.isFinite(Number(item.amount)) || Number(item.amount) < 0);
    if (invalid) return toast.error('Enter a description and a valid amount for every line');
    setBusy(true);
    try {
      const body = {
        sale_date: date,
        items: items.map(({ description, amount }) => ({ description: description.trim(), amount: Number(amount) })),
      };
      if (invoice) {
        await updateRetailerInvoice(invoice.id, body);
        toast.success(`Invoice ${invoice.invoice_no} updated`);
        navigate(`/billing/${invoice.id}`);
      } else {
        const response = await createInvoice({ ...body, invoice_type: 'retailer', idempotency_key: draftKey });
        toast.success(`Invoice ${response.data.invoice_no} saved`);
        navigate(`/billing/${response.data.id}`, { state: { justCreated: true } });
      }
    } catch (error) {
      toast.error(errorMessage(error), { duration: 6000 });
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={invoice ? `Edit retailer invoice ${invoice.invoice_no}` : 'Create retailer invoice'} description="Enter a product or service description and its amount."
        actions={<>
          {invoice
            ? <Link to={`/billing/${invoice.id}`} className="btn-secondary"><ArrowLeft className="h-4 w-4" />Invoice</Link>
            : <>
              <button type="button" className="btn-secondary" onClick={onBack}><ArrowLeft className="h-4 w-4" />Change type</button>
              <Link to="/billing" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Invoices</Link>
            </>}
        </>} />
      <div className="card card-pad max-w-3xl mx-auto space-y-5">
        <FormField label="Invoice date">
          <input type="date" className="input" value={date} max={todayStr()} onChange={(event) => setDate(event.target.value)} />
        </FormField>
        <div className="space-y-3">
          {items.map((item, index) => (
            <div key={item.id} className="grid gap-3 sm:grid-cols-[1fr_180px_40px] items-end">
              <FormField label={index === 0 ? 'Product / Service Description' : `Description ${index + 1}`}>
                <input className="input" value={item.description} maxLength={500} placeholder="Description"
                  onChange={(event) => updateItem(item.id, { description: event.target.value })} />
              </FormField>
              <FormField label={index === 0 ? 'Amount / Price' : 'Amount'}>
                <input className="input text-right" type="number" min="0" step="0.01" value={item.amount} placeholder="0.00"
                  onChange={(event) => updateItem(item.id, { amount: event.target.value })} />
              </FormField>
              <button type="button" className="btn-icon hover:!text-danger mb-0.5" aria-label="Remove line"
                disabled={items.length === 1} onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button type="button" className="btn-secondary" onClick={() => setItems((current) => [...current, { id: uuid(), description: '', amount: '' }])}>
            <Plus className="h-4 w-4" />Add description
          </button>
        </div>
        <div className="border-t border-line pt-4 flex justify-between text-base font-semibold">
          <span>Total</span><span className="tnum">{fmtMoney(total)}</span>
        </div>
        <button type="button" className="btn-primary w-full h-11 text-[15px]" onClick={save} disabled={busy}>
          {busy ? 'Saving invoice…' : invoice ? 'Update retailer invoice' : 'Save retailer invoice'}
        </button>
      </div>
    </>
  );
}
