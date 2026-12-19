import { ChevronLeft, ChevronRight } from 'lucide-react';
export default function Pagination({ meta, onPage }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.total, meta.page * meta.limit);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-line text-[13px] text-ink-muted">
      <span>Showing <b className="text-ink">{from}–{to}</b> of <b className="text-ink">{meta.total.toLocaleString()}</b></span>
      <div className="flex items-center gap-1">
        <button className="btn-icon" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <span className="px-2 tnum">Page {meta.page} / {meta.totalPages}</span>
        <button className="btn-icon" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
