import PDFDocument from 'pdfkit';

const collect = (doc) => new Promise((resolve, reject) => {
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);
  doc.end();
});

export const money = (n, cur = '') => `${cur ? `${cur} ` : ''}${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const INK = '#0F172A'; const MUTED = '#64748B'; const LINE = '#E2E8F0'; const BLUE = '#2563EB';

const retailerInvoicePdf = (inv) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const cur = inv.shop.currency || 'PKR';
  const L = 40; const R = 555;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(inv.shop.shop_name, L, 40);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  [inv.shop.address, inv.shop.phone && `Phone: ${inv.shop.phone}`, inv.shop.email].filter(Boolean).forEach((t) => doc.text(t, L, doc.y));
  doc.font('Helvetica-Bold').fontSize(16).fillColor(BLUE).text('RETAILER INVOICE', 330, 40, { width: R - 330, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(INK)
    .text(`Invoice No: ${inv.invoice_no}`, 330, 64, { width: R - 330, align: 'right' })
    .text(`Date: ${inv.sale_date}`, 330, 77, { width: R - 330, align: 'right' });
  if (inv.status === 'cancelled') doc.fillColor('#DC2626').font('Helvetica-Bold').text('CANCELLED', 330, 90, { width: R - 330, align: 'right' });

  const header = (y) => {
    doc.rect(L, y, R - L, 22).fill('#F1F5F9');
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(9)
      .text('Product / Service Description', L + 8, y + 7, { width: 360 })
      .text('Amount', 430, y + 7, { width: R - 438, align: 'right' });
    return y + 26;
  };
  let y = header(Math.max(doc.y, 110) + 18);
  for (const item of inv.items) {
    const h = Math.max(24, doc.heightOfString(item.description, { width: 350, fontSize: 10 }) + 12);
    if (y + h > 740) { doc.addPage(); y = header(40); }
    doc.font('Helvetica').fontSize(10).fillColor(INK)
      .text(item.description, L + 8, y + 6, { width: 350 })
      .text(money(item.amount, cur), 430, y + 6, { width: R - 438, align: 'right' });
    doc.moveTo(L, y + h).lineTo(R, y + h).strokeColor(LINE).stroke();
    y += h;
  }
  if (y > 700) { doc.addPage(); y = 40; }
  y += 14;
  doc.moveTo(340, y).lineTo(R, y).strokeColor(LINE).stroke(); y += 10;
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK)
    .text('Total', 340, y, { width: 100 })
    .text(money(inv.total, cur), 440, y, { width: R - 440, align: 'right' });
  if (inv.shop.invoice_footer) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(inv.shop.invoice_footer, L, 780, { width: R - L, align: 'center' });
  }
  return collect(doc);
};

/**
 * Customer invoice (A4). Takes the customer-facing invoice object, which by construction never
 * contains partner information, so partner names cannot leak onto the printout.
 */
export const invoicePdf = (inv) => {
  if (inv.invoice_type === 'retailer') return retailerInvoicePdf(inv);
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const cur = inv.shop.currency || 'PKR';
  const L = 40; const R = 555;

  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(inv.shop.shop_name, L, 40);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  [inv.shop.address, inv.shop.phone && `Phone: ${inv.shop.phone}`, inv.shop.email].filter(Boolean).forEach((t) => doc.text(t, L, doc.y));
  doc.font('Helvetica-Bold').fontSize(16).fillColor(BLUE).text('INVOICE', 380, 40, { width: R - 380, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(INK)
    .text(`Invoice No: ${inv.invoice_no}`, 380, 64, { width: R - 380, align: 'right' })
    .text(`Date: ${inv.sale_date}`, 380, 77, { width: R - 380, align: 'right' });
  if (inv.status === 'cancelled') doc.fillColor('#DC2626').font('Helvetica-Bold').text('CANCELLED', 380, 90, { width: R - 380, align: 'right' });

  let y = Math.max(doc.y, 110) + 14;
  doc.moveTo(L, y).lineTo(R, y).strokeColor(LINE).stroke();
  y += 10;
  doc.fillColor(MUTED).font('Helvetica').fontSize(8).text('BILL TO', L, y);
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(inv.customer.name, L, y + 12);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  [inv.customer.phone, inv.customer.address].filter(Boolean).forEach((t) => doc.text(t, L, doc.y));
  y = Math.max(doc.y, y + 40) + 14;

  const cols = [
    { k: 'n', label: '#', x: L, w: 22, align: 'left' },
    { k: 'code', label: 'Item Code', x: L + 22, w: 82, align: 'left' },
    { k: 'desc', label: 'Description', x: L + 104, w: 204, align: 'left' },
    { k: 'qty', label: 'Qty', x: L + 308, w: 40, align: 'right' },
    { k: 'price', label: 'Unit Price', x: L + 348, w: 80, align: 'right' },
    { k: 'total', label: 'Total', x: L + 428, w: 87, align: 'right' },
  ];
  const header = (yy) => {
    doc.rect(L, yy, R - L, 20).fill('#F1F5F9');
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(8.5);
    cols.forEach((c) => doc.text(c.label, c.x + 4, yy + 6, { width: c.w - 8, align: c.align }));
    return yy + 24;
  };
  y = header(y);
  inv.items.forEach((it, i) => {
    const desc = [it.description, it.brand].filter(Boolean).join(' - ');
    const h = Math.max(18, doc.heightOfString(desc, { width: 196, fontSize: 9 }) + 8);
    if (y + h > 740) { doc.addPage(); y = header(40); }
    doc.font('Helvetica').fontSize(9).fillColor(INK);
    const vals = { n: String(i + 1), code: it.item_code, desc, qty: String(it.quantity),
      price: money(it.unit_price), total: money(it.line_total) };
    cols.forEach((c) => doc.text(vals[c.k], c.x + 4, y + 3, { width: c.w - 8, align: c.align }));
    if (it.discount > 0) doc.fontSize(7.5).fillColor(MUTED).text(`Item discount: ${money(it.discount)}`, cols[2].x + 4, y + h - 10, { width: 196 });
    doc.moveTo(L, y + h).lineTo(R, y + h).strokeColor(LINE).stroke();
    y += h;
  });

  if (y > 650) { doc.addPage(); y = 40; }
  y += 12;
  const row = (label, value, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 9.5).fillColor(INK)
      .text(label, 340, y, { width: 110, align: 'left' }).text(`${cur} ${money(value)}`, 440, y, { width: R - 440, align: 'right' });
    y += bold ? 20 : 16;
  };
  row('Subtotal', inv.subtotal);
  if (inv.discount > 0) row('Discount', -inv.discount);
  doc.moveTo(340, y).lineTo(R, y).strokeColor(LINE).stroke(); y += 6;
  row('Grand Total', inv.total, true);
  row('Payment Received', inv.amount_paid);
  row('Remaining Balance', inv.balance, true);
  if (inv.payment_method) doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(`Payment method: ${inv.payment_method}`, L, y - 52);

  if (inv.shop.invoice_footer) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(inv.shop.invoice_footer, L, 780, { width: R - L, align: 'center' });
  }
  return collect(doc);
};

/** Generic landscape table PDF used for report exports. */
export const tablePdf = ({ title, subtitle, columns, rows, summary = [] }) => {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
  const W = 842 - 60;
  doc.font('Helvetica-Bold').fontSize(15).fillColor(INK).text(title, 30, 30);
  if (subtitle) doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(subtitle);
  doc.moveDown(0.5);
  if (summary.length) {
    doc.font('Helvetica').fontSize(9).fillColor(INK).text(summary.map((s) => `${s.label}: ${s.value}`).join('     '));
    doc.moveDown(0.5);
  }
  const colW = W / columns.length;
  let y = doc.y + 4;
  const head = () => {
    doc.rect(30, y, W, 18).fill('#F1F5F9'); doc.fillColor(INK).font('Helvetica-Bold').fontSize(8);
    columns.forEach((c, i) => doc.text(c.label, 30 + i * colW + 3, y + 5, { width: colW - 6, align: c.type === 'number' || c.type === 'money' ? 'right' : 'left', lineBreak: false }));
    y += 22;
  };
  head();
  rows.forEach((r) => {
    if (y > 545) { doc.addPage(); y = 30; head(); }
    doc.font('Helvetica').fontSize(8).fillColor(INK);
    columns.forEach((c, i) => {
      let v = r[c.key]; if (v === null || v === undefined) v = '';
      if (c.type === 'money' && v !== '') v = money(v);
      doc.text(String(v), 30 + i * colW + 3, y, { width: colW - 6, align: c.type === 'number' || c.type === 'money' ? 'right' : 'left', lineBreak: false, ellipsis: true });
    });
    y += 14; doc.moveTo(30, y - 2).lineTo(30 + W, y - 2).strokeColor(LINE).lineWidth(0.5).stroke();
  });
  if (!rows.length) doc.fillColor(MUTED).text('No data for the selected period.', 30, y + 4);
  return collect(doc);
};
