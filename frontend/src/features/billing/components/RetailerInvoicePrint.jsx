import { forwardRef } from 'react';
import { fmtDate } from '../../../utils/format.jsx';

const money = (n) => Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const RetailerInvoicePrint = forwardRef(function RetailerInvoicePrint({ invoice: inv }, ref) {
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
          <div style={{ fontSize: 20, fontWeight: 700, color: '#2563EB' }}>RETAILER INVOICE</div>
          <div style={{ marginTop: 6, lineHeight: 1.6 }}><div>Invoice No: <b>{inv.invoice_no}</b></div><div>Date: {fmtDate(inv.sale_date)}</div></div>
          {inv.status === 'cancelled' && <div style={{ color: '#DC2626', fontWeight: 700, marginTop: 4 }}>CANCELLED</div>}
        </div>
      </div>
      <hr style={{ margin: '18px 0', borderColor: '#E2E8F0' }} />
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#F1F5F9' }}>
            <th style={{ padding: '9px 10px', textAlign: 'left', fontSize: 11 }}>Product / Service Description</th>
            <th style={{ padding: '9px 10px', textAlign: 'right', fontSize: 11, width: '35%' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.items.map((item, index) => (
            <tr key={index} style={{ borderBottom: '1px solid #E2E8F0' }}>
              <td style={{ padding: '12px 10px' }}>{item.description}</td>
              <td style={{ padding: '12px 10px', textAlign: 'right' }}>{cur} {money(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginLeft: 'auto', width: '64mm', marginTop: 18, lineHeight: 1.9 }}>
        <div className="flex justify-between" style={{ borderTop: '1px solid #E2E8F0', fontWeight: 700, fontSize: 15, paddingTop: 6 }}>
          <span>Total</span><span>{cur} {money(inv.total)}</span>
        </div>
      </div>
      {inv.shop.invoice_footer && <div style={{ position: 'absolute', left: '14mm', right: '14mm', bottom: '12mm', textAlign: 'center', color: '#64748B' }}>{inv.shop.invoice_footer}</div>}
    </div>
  );
});

export default RetailerInvoicePrint;
