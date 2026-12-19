import { Search, X } from 'lucide-react';
export default function SearchInput({ value, onChange, placeholder = 'Search…', className = '', autoFocus }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint pointer-events-none" />
      <input className="input pl-9 pr-8" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} />
      {value && <button className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink" onClick={() => onChange('')} aria-label="Clear search"><X className="h-4 w-4" /></button>}
    </div>
  );
}
