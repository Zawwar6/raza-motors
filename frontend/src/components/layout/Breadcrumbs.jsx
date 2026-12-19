import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { NAV } from '../../constants/index.js';

const EXTRA = { new: 'New invoice' };
export const labelFor = (seg) => NAV.find((n) => n.to === `/${seg}`)?.label || EXTRA[seg] || (/^[0-9a-f-]{20,}$/i.test(seg) ? 'Details' : seg.charAt(0).toUpperCase() + seg.slice(1));

export default function Breadcrumbs() {
  const segs = useLocation().pathname.split('/').filter(Boolean);
  const crumbs = [{ to: '/', label: 'Home' }, ...segs.map((s, i) => ({ to: `/${segs.slice(0, i + 1).join('/')}`, label: labelFor(s) }))];
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-ink-muted">
      {crumbs.map((c, i) => (
        <span key={c.to} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3" />}
          {i === crumbs.length - 1 ? <span className="text-ink font-medium">{c.label}</span> : <Link className="hover:text-ink" to={c.to}>{c.label}</Link>}
        </span>
      ))}
    </nav>
  );
}
