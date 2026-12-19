import { Inbox } from 'lucide-react';
export default function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', message, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="h-11 w-11 rounded-full bg-slate-100 flex items-center justify-center mb-3"><Icon className="h-5 w-5 text-ink-muted" /></div>
      <p className="font-medium text-ink">{title}</p>
      {message && <p className="text-ink-muted mt-1 max-w-sm">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
