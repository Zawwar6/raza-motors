import { forwardRef } from 'react';
import { fmtDate } from '../../../utils/format.jsx';

const money = (n) => Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * A4 customer invoice. It receives the customer-facing invoice object from /billing/invoices/:id,
 * which never contains partner information, so partner names cannot be printed.
 */
const InvoicePrint = forwardRef(function InvoicePrint({ invoice: inv }, ref) {
  const cur = inv.shop.currency || 'PKR';
  return (
    <div ref={ref} className="invoice-sheet bg-white text-[#0F172A] mx-auto" style={{ width: '210mm', minHeight: '297mm', padding: '14mm', fontSize: 12, position: 'relative' }}>
      <div className="flex justify-between items-start">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{inv.shop.shop_name}</h1>
          <div style={{ color: '#64748B', marginTop: 4, lineHeight: 1.5 }}>
            {inv.shop.address && <div>{inv.shop.address}</div>}{inv.shop.phone && <div>Phone: {inv.shop.phone}</div>}{inv.shop.email && <div>{inv.shop.email}</div>}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#2563EB' }}>INVOICE</div>
          <div style={{ marginTop: 6, lineHeight: 1.6 }}><div>Invoice No: <b>{inv.invoice_no}</b></div><div>Date: {fmtDate(inv.sale_date)}</div></div>
          {inv.status === 'cancelled' && <div style={{ color: '#DC2626', fontWeight: 700, marginTop: 4 }}>CANCELLED</div>}
        </div>
      </div>
      <hr style={{ margin: '14px 0', borderColor: '#E2E8F0' }} />
      <div style={{ marginBottom: 14 }}>
        <div style={{ color: '#64748B', fontSize: 10, letterSpacing: '0.06em' }}>BILL TO</div>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{inv.customer.name}</div>
        {inv.customer.phone && <div style={{ color: '#64748B' }}>{inv.customer.phone}</div>}
        {inv.customer.address && <div style={{ color: '#64748B' }}>{inv.customer.address}</div>}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#F1F5F9' }}>
            {['#', 'Item Code', 'Description', 'Qty', 'Unit Price', 'Total'].map((h, i) => (
              <th key={h} style={{ padding: '7px 8px', textAlign: i >= 3 ? 'right' : 'left', fontSize: 11 }}>{h}</th>))}
          </tr>
        </thead>
        <tbody>
          {inv.items.map((it, i) => (
            <tr key={i} style={{ borderBottom: '1px solid #E2E8F0' }}>
              <td style={{ padding: '7px 8px' }}>{i + 1}</td><td style={{ padding: '7px 8px', fontWeight: 600 }}>{it.item_code}</td>
              <td style={{ padding: '7px 8px' }}>{[it.description, it.brand].filter(Boolean).join(' - ')}{it.discount > 0 && <div style={{ color: '#64748B', fontSize: 10 }}>Item discount: {money(it.discount)}</div>}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right' }}>{it.quantity}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right' }}>{money(it.unit_price)}</td>
              <td style={{ padding: '7px 8px', textAlign: 'right' }}>{money(it.line_total)}</td>
            </tr>))}
        </tbody>
      </table>
      <div style={{ marginLeft: 'auto', width: '64mm', marginTop: 14, lineHeight: 1.9 }}>
        {[['Subtotal', inv.subtotal], ...(inv.discount > 0 ? [['Discount', -inv.discount]] : [])].map(([l, v]) => (
          <div key={l} className="flex justify-between"><span>{l}</span><span>{cur} {money(v)}</span></div>))}
        <div className="flex justify-between" style={{ borderTop: '1px solid #E2E8F0', fontWeight: 700, fontSize: 14, paddingTop: 4 }}><span>Grand Total</span><span>{cur} {money(inv.total)}</span></div>
        <div className="flex justify-between"><span>Payment Received</span><span>{cur} {money(inv.amount_paid)}</span></div>
        <div className="flex justify-between" style={{ fontWeight: 700 }}><span>Remaining Balance</span><span>{cur} {money(inv.balance)}</span></div>
        {inv.payment_method && <div style={{ color: '#64748B', fontSize: 11 }}>Payment method: {inv.payment_method}</div>}
      </div>
      {inv.shop.invoice_footer && <div style={{ position: 'absolute', left: '14mm', right: '14mm', bottom: '12mm', textAlign: 'center', color: '#64748B' }}>{inv.shop.invoice_footer}</div>}
    </div>
  );
});
export default InvoicePrint;
