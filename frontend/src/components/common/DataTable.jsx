import LoadingSpinner from './LoadingSpinner.jsx';
import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';

/**
 * columns: [{ key, header, render?(row), align?: 'right', className?, width? }]
 * Tables scroll horizontally on small screens instead of breaking the layout.
 */
export default function DataTable({ columns, rows, loading, error, onRetry, rowKey = 'id', onRowClick, empty, dense = false, footer }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (loading && !rows?.length) return <LoadingSpinner />;
  if (!rows?.length) return empty || <EmptyState />;
  return (
    <div className={`overflow-x-auto ${loading ? 'opacity-60 transition-opacity' : ''}`}>
      <table className="w-full border-collapse">
        <thead>
          <tr>{columns.map((c) => (
            <th key={c.key} className={`th ${c.align === 'right' ? 'text-right' : ''} ${c.className || ''}`} style={c.width ? { width: c.width } : undefined}>{c.header}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? i}
              className={`${onRowClick ? 'cursor-pointer' : ''} hover:bg-slate-50/70`} onClick={onRowClick ? () => onRowClick(row) : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={`td ${dense ? '!py-1.5' : ''} ${c.align === 'right' ? 'text-right tnum whitespace-nowrap' : ''} ${c.className || ''}`}>
                  {c.render ? c.render(row) : (row[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer}
      </table>
    </div>
  );
}
