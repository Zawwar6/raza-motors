import { Loader2 } from 'lucide-react';
export default function LoadingSpinner({ label = 'Loading…', className = '' }) {
  return (
    <div className={`flex items-center justify-center gap-2 py-12 text-ink-muted ${className}`} role="status">
      <Loader2 className="h-4 w-4 animate-spin" /> <span>{label}</span>
    </div>
  );
}
