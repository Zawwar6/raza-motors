import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Trash2, ArrowLeft, ReceiptText } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { getSettings } from '../../sales/services/salesService.js';
import { createInvoice, searchCustomers } from '../services/billingService.js';
import CustomerPicker from '../components/CustomerPicker.jsx';
import ProductPicker from '../components/ProductPicker.jsx';
import { fmtMoney, todayStr, uuid } from '../../../utils/format.jsx';
import { errorMessage } from '../../../lib/api.js';
import RetailerInvoiceForm from '../components/RetailerInvoiceForm.jsx';

const bucketKey = (id, loc, gid) => `${id}|${loc}|${gid || ''}`;

function SellerInvoiceForm({ onBack }) {
  const nav = useNavigate();
  const settings = useFetch(getSettings, []);
  const walkIn = useFetch(() => searchCustomers({ q: 'walk' }), []);
  const [customer, setCustomer] = useState(null);
  const [items, setItems] = useState([]);
  const [date, setDate] = useState(todayStr());
  const [discount, setDiscount] = useState('');
  const [paid, setPaid] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [method, setMethod] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftKey] = useState(uuid);            // one idempotency key per invoice draft: double clicks / retries cannot create two invoices

  useEffect(() => { if (!customer && walkIn.data) setCustomer(walkIn.data.find((c) => c.is_walk_in) || null); }, [walkIn.data]); // eslint-disable-line

  const subtotal = useMemo(() => items.reduce((a, i) => a + i.quantity * i.unit_price - (Number(i.discount) || 0), 0), [items]);
  const disc = Math.min(Number(discount) || 0, subtotal);
  const total = Math.max(0, subtotal - disc);
  const isWalkIn = !!customer?.is_walk_in;
  const paidNum = isWalkIn || !paidTouched ? total : Number(paid) || 0;
  const balance = total - paidNum;

  const cartQty = (id, loc, gid) => items.filter((i) => bucketKey(i.inventory_id, i.location, i.godown_id) === bucketKey(id, loc, gid)).reduce((a, i) => a + i.quantity, 0);
  const add = (r, loc, gid, available, label) => {
    const k = bucketKey(r.inventory_id, loc, gid);
    setItems((cur) => {
      const ex = cur.find((i) => i.k === k);
      if (ex) return cur.map((i) => (i.k === k ? { ...i, quantity: Math.min(available, i.quantity + 1) } : i));
      const buckets = [
        ...(r.shop_qty > 0 ? [{ location: 'shop', godown_id: null, label: 'Shop', available: r.shop_qty }] : []),
        ...r.godown_buckets.map((g) => ({ location: 'godown', godown_id: g.godown_id, label: g.godown_name, available: g.quantity })),
      ];
      return [...cur, { k, inventory_id: r.inventory_id, item_code: r.item_code, description: r.description, brand: r.brand, type: r.type, partner_name: r.partner_name,
        location: loc, godown_id: gid, bucketLabel: label, available, buckets, quantity: 1, unit_price: r.rate, discount: '' }];
    });
  };
  const patch = (k, p) => setItems((cur) => cur.map((i) => (i.k === k ? { ...i, ...p } : i)));
  const changeSource = (it, value) => {
    const b = it.buckets.find((x) => `${x.location}|${x.godown_id || ''}` === value);
    const k = bucketKey(it.inventory_id, b.location, b.godown_id);
    if (items.some((x) => x.k === k && x.k !== it.k)) return toast.error('That stock source is already on this invoice');
    patch(it.k, { k, location: b.location, godown_id: b.godown_id, available: b.available, bucketLabel: b.label, quantity: Math.min(it.quantity, b.available) });
  };

  const problems = [];
  items.forEach((i) => { if (!(i.quantity >= 1)) problems.push(`${i.item_code}: quantity must be at least 1`); if (i.quantity > i.available) problems.push(`${i.item_code}: only ${i.available} available in ${i.bucketLabel}`); });
  if (Number(discount) > subtotal) problems.push('Discount is larger than the subtotal');
  if (!isWalkIn && paidNum > total) problems.push('Payment is larger than the total');

  const save = async () => {
    if (busy) return;
    if (!items.length) return toast.error('Add at least one item');
    if (problems.length) return toast.error(problems[0]);
    setBusy(true);
    try {
      const r = await createInvoice({
        idempotency_key: draftKey, customer_id: customer?.id, sale_date: date, discount: disc, amount_paid: paidNum, payment_method: method, notes: notes || undefined,
        items: items.map((i) => ({ partner_inventory_id: i.inventory_id, location: i.location, godown_id: i.godown_id || undefined, quantity: Number(i.quantity), unit_price: Number(i.unit_price), discount: Number(i.discount) || 0 })),
      });
      toast.success(`Invoice ${r.data.invoice_no} saved`);
      nav(`/billing/${r.data.id}`, { state: { justCreated: true } });
    } catch (e) { toast.error(errorMessage(e), { duration: 6000 }); setBusy(false); }
  };

  const methods = settings.data?.payment_methods || ['Cash', 'Bank Transfer'];
  return (
    <>
      <PageHeader title="Create invoice" description="Search a product, choose whose stock (partner) and which location to sell from, then save."
        actions={<>
          <button type="button" className="btn-secondary" onClick={onBack}><ArrowLeft className="h-4 w-4" />Change type</button>
          <Link to="/billing" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Invoices</Link>
        </>} />
      <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          <ProductPicker onAdd={add} cartQty={cartQty} />
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h3 className="font-semibold">Invoice items ({items.length})</h3>
              <span className="text-xs text-ink-muted">Partner shown here for your reference only — it is not printed.</span>
            </div>
            {!items.length ? <EmptyState icon={ReceiptText} title="No items yet" message="Pick a stock source from the search results above." /> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr>{['Item', 'Source', 'Qty', 'Price', 'Disc.', 'Total', ''].map((h, i) => <th key={i} className={`th !px-2 ${i >= 2 && i <= 5 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
                  <tbody>
                    {items.map((it) => {
                      const line = it.quantity * it.unit_price - (Number(it.discount) || 0);
                      const over = it.quantity > it.available;
                      return (
                        <tr key={it.k}>
                          <td className="td !px-2 min-w-[140px]"><b>{it.item_code}</b> <span className="text-ink-muted">{it.description}</span>
                            <div className="text-xs text-ink-muted">{[it.brand, it.type].filter(Boolean).join(' · ')} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-ink">{it.partner_name}</span></div></td>
                          <td className="td !px-2"><select className="input !w-[7.5rem] !px-2" value={`${it.location}|${it.godown_id || ''}`} onChange={(e) => changeSource(it, e.target.value)} aria-label="Stock source">
                            {it.buckets.map((b) => <option key={`${b.location}|${b.godown_id || ''}`} value={`${b.location}|${b.godown_id || ''}`}>{b.label} ({b.available})</option>)}</select></td>
                          <td className="td !px-2 text-right"><input className={`input !w-16 !px-2 text-right ${over ? '!border-danger' : ''}`} type="number" min="1" max={it.available} value={it.quantity}
                            onChange={(e) => patch(it.k, { quantity: e.target.value === '' ? '' : Number(e.target.value) })} aria-label="Quantity" />
                            <div className={`text-[11px] mt-0.5 ${over ? 'text-danger' : 'text-ink-muted'}`}>max {it.available}</div></td>
                          <td className="td !px-2 text-right"><input className="input !w-24 !px-2 text-right" type="number" min="0" step="0.01" value={it.unit_price} onChange={(e) => patch(it.k, { unit_price: e.target.value === '' ? '' : Number(e.target.value) })} aria-label="Unit price" /></td>
                          <td className="td !px-2 text-right"><input className="input !w-20 !px-2 text-right" type="number" min="0" step="0.01" value={it.discount} placeholder="0" onChange={(e) => patch(it.k, { discount: e.target.value })} aria-label="Item discount" /></td>
                          <td className="td !px-2 text-right font-semibold tnum whitespace-nowrap">{fmtMoney(line)}</td>
                          <td className="td !px-1 text-right"><button className="btn-icon hover:!text-danger" aria-label="Remove item" onClick={() => setItems((c) => c.filter((x) => x.k !== it.k))}><Trash2 className="h-4 w-4" /></button></td>
                        </tr>);
                    })}
                  </tbody>
                </table>
              </div>)}
          </div>
        </div>

        <div className="card card-pad space-y-4 xl:sticky xl:top-24">
          <CustomerPicker value={customer} onChange={setCustomer} />
          <FormField label="Invoice date"><input type="date" className="input" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></FormField>
          <div className="border-t border-line pt-4 space-y-2">
            <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span className="tnum">{fmtMoney(subtotal)}</span></div>
            <div className="flex items-center justify-between gap-3"><span className="text-ink-muted">Invoice discount</span>
              <input className="input !w-32 text-right" type="number" min="0" step="0.01" value={discount} placeholder="0" onChange={(e) => setDiscount(e.target.value)} aria-label="Invoice discount" /></div>
            <div className="flex justify-between text-base font-semibold pt-1"><span>Grand total</span><span className="tnum">{fmtMoney(total)}</span></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Payment method"><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select></FormField>
            <FormField label="Payment received" hint={isWalkIn ? 'Walk-in sales are paid in full' : undefined}>
              <input className="input text-right" type="number" min="0" step="0.01" disabled={isWalkIn} value={isWalkIn || !paidTouched ? total : paid}
                onChange={(e) => { setPaidTouched(true); setPaid(e.target.value); }} /></FormField>
          </div>
          <div className={`flex justify-between rounded-lg px-3 py-2 ${balance > 0 ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}>
            <span className="font-medium">Remaining balance</span><span className="font-semibold tnum">{fmtMoney(Math.max(0, balance))}</span></div>
          <FormField label="Notes (optional)"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></FormField>
          {problems.length > 0 && <ul className="text-xs text-danger list-disc pl-4 space-y-0.5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <button className="btn-primary w-full h-11 text-[15px]" onClick={save} disabled={busy || !items.length}>{busy ? 'Saving invoice…' : 'Save invoice & deduct stock'}</button>
        </div>
      </div>
    </>
  );
}

export default function NewInvoicePage() {
  const [searchParams] = useSearchParams();
  const [type, setType] = useState(() => searchParams.get('type') === 'seller' ? 'seller' : null);
  if (type === 'retailer') return <RetailerInvoiceForm onBack={() => setType(null)} />;
  if (type === 'seller') return <SellerInvoiceForm onBack={() => setType(null)} />;
  return (
    <>
      <PageHeader title="Create invoice" description="Choose the type of invoice you want to create."
        actions={<Link to="/billing" className="btn-secondary"><ArrowLeft className="h-4 w-4" />Invoices</Link>} />
      <div className="grid md:grid-cols-2 gap-4 max-w-3xl mx-auto">
        <button type="button" className="card card-pad text-left hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          onClick={() => setType('retailer')}>
          <ReceiptText className="h-6 w-6 text-primary mb-3" />
          <span className="block font-semibold text-lg">Retailer Invoice</span>
          <span className="block text-sm text-ink-muted mt-1">A simple invoice with product or service descriptions and amounts.</span>
        </button>
        <button type="button" className="card card-pad text-left hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          onClick={() => setType('seller')}>
          <ReceiptText className="h-6 w-6 text-primary mb-3" />
          <span className="block font-semibold text-lg">Seller Invoice</span>
          <span className="block text-sm text-ink-muted mt-1">The existing inventory-backed invoice with stock, quantity and payment details.</span>
        </button>
      </div>
    </>
  );
}
