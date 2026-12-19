import dayjs from 'dayjs';

export const CURRENCY = 'Rs';
export const fmtMoney = (n) => `${CURRENCY} ${Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const fmtNum = (n) => Number(n || 0).toLocaleString('en-PK');
export const fmtDate = (d) => (d ? dayjs(d).format('DD MMM YYYY') : '—');
export const fmtDateTime = (d) => (d ? dayjs(d).format('DD MMM YYYY, h:mm A') : '—');
export const todayStr = () => dayjs().format('YYYY-MM-DD');

/** Wrap matches of `term` in <mark> (used for search-result highlighting). */
export const Highlight = ({ text, term }) => {
  const s = text == null ? '' : String(text);
  const t = (term || '').trim();
  if (!t || !s) return <>{s || '—'}</>;
  const i = s.toLowerCase().indexOf(t.toLowerCase());
  if (i < 0) return <>{s}</>;
  return <>{s.slice(0, i)}<mark className="bg-primary-soft text-primary rounded-sm px-0.5 font-semibold">{s.slice(i, i + t.length)}</mark>{s.slice(i + t.length)}</>;
};

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`);

export const MOVEMENT_LABELS = {
  stock_in: 'Stock in', stock_out: 'Stock out', adjustment: 'Adjustment', sale: 'Sale', sale_reversal: 'Sale reversal',
  transfer_in: 'Transfer in', transfer_out: 'Transfer out', import: 'Excel import',
};
