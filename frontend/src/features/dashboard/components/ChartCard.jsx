import EmptyState from '../../../components/common/EmptyState.jsx';
import { BarChart3 } from 'lucide-react';
export default function ChartCard({ title, subtitle, empty, children, className = '', right }) {
  return (
    <div className={`card ${className}`}>
      <div className="px-5 pt-4 flex items-start justify-between gap-3">
        <div><h3 className="font-semibold">{title}</h3>{subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}</div>{right}
      </div>
      <div className="p-3 pt-2 h-[260px]">
        {empty ? <EmptyState icon={BarChart3} title="No data for this period" message="Charts fill in as sales are recorded." /> : children}
      </div>
    </div>
  );
}
