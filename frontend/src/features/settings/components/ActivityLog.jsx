import { useState } from 'react';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get } from '../../../lib/api.js';
import { fmtDateTime } from '../../../utils/format.jsx';

export default function ActivityLog() {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error, reload } = useFetch(() => get('/settings/audit-logs', { page, limit: 25 }), [page]);
  return (
    <div className="card overflow-hidden">
      <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} columns={[
        { key: 'created_at', header: 'When', render: (r) => fmtDateTime(r.created_at) }, { key: 'user_name', header: 'User' },
        { key: 'action', header: 'Action', render: (r) => <span className="font-medium">{r.action}</span> }, { key: 'entity', header: 'Record' },
        { key: 'details', header: 'Details', render: (r) => <span className="text-xs text-ink-muted break-all">{r.details ? JSON.stringify(r.details).slice(0, 140) : ''}</span> }]} />
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
