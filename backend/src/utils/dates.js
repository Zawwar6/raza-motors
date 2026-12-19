import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);
export const TZ = 'Asia/Karachi';
export const today = () => dayjs().tz(TZ);
export const fmt = (d) => d.format('YYYY-MM-DD');

/** Resolve a named range or custom from/to into inclusive 'YYYY-MM-DD' strings. */
export const resolveRange = ({ range = 'this_month', from, to } = {}) => {
  const t = today();
  switch (range) {
    case 'today': return { from: fmt(t), to: fmt(t), range };
    case 'yesterday': { const y = t.subtract(1, 'day'); return { from: fmt(y), to: fmt(y), range }; }
    case 'last_7_days': return { from: fmt(t.subtract(6, 'day')), to: fmt(t), range };
    case 'last_30_days': return { from: fmt(t.subtract(29, 'day')), to: fmt(t), range };
    case 'prev_month': { const p = t.subtract(1, 'month'); return { from: fmt(p.startOf('month')), to: fmt(p.endOf('month')), range }; }
    case 'this_year': return { from: fmt(t.startOf('year')), to: fmt(t), range };
    case 'custom':
      if (from && to) return from <= to ? { from, to, range } : { from: to, to: from, range };
      return { from: fmt(t.startOf('month')), to: fmt(t), range: 'this_month' };
    case 'this_month':
    default: return { from: fmt(t.startOf('month')), to: fmt(t), range: 'this_month' };
  }
};
