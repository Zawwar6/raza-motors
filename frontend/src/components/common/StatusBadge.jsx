const TONES = {
  success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger',
  info: 'bg-primary-soft text-primary', neutral: 'bg-slate-100 text-ink-muted',
};
const MAP = {
  paid: ['success', 'Paid'], partial: ['warning', 'Partial'], unpaid: ['danger', 'Unpaid'],
  completed: ['success', 'Completed'], cancelled: ['neutral', 'Cancelled'],
  new: ['success', 'New'], duplicate_db: ['warning', 'In system'], duplicate_file: ['warning', 'Repeated in file'], invalid: ['danger', 'Invalid'],
  low: ['warning', 'Low stock'], ok: ['success', 'In stock'], out: ['danger', 'Out of stock'], active: ['success', 'Active'], inactive: ['neutral', 'Inactive'],
};
export default function StatusBadge({ status, tone, children }) {
  const [t, label] = MAP[status] || [tone || 'neutral', children || status];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone || t]}`}>{children || label}</span>;
}
