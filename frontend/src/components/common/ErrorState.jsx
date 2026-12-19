import { AlertTriangle } from 'lucide-react';
export default function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center text-center py-10 px-4">
      <AlertTriangle className="h-6 w-6 text-danger mb-2" />
      <p className="font-medium">Could not load this data</p>
      <p className="text-ink-muted mt-1 max-w-md">{message}</p>
      {onRetry && <button className="btn-secondary btn-sm mt-3" onClick={onRetry}>Try again</button>}
    </div>
  );
}
