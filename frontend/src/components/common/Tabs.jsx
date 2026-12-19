export default function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 border-b border-line overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${value === t.value ? 'border-primary text-primary' : 'border-transparent text-ink-muted hover:text-ink'}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
