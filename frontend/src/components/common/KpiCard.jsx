export default function KpiCard({ label, value, hint, icon: Icon, tone = 'primary' }) {
  const tones = { primary: 'bg-primary-soft text-primary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', danger: 'bg-danger-soft text-danger', neutral: 'bg-slate-100 text-ink-muted' };
  return (
    <div className="card card-pad flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[13px] text-ink-muted">{label}</p>
        <p className="mt-1 text-[22px] leading-7 font-semibold tracking-tight tnum truncate">{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      </div>
      {Icon && <div className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center ${tones[tone]}`}><Icon className="h-[18px] w-[18px]" /></div>}
    </div>
  );
}
