import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import Modal from '../../../components/common/Modal.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { saveBlob, errorMessage } from '../../../lib/api.js';
import { getHistory, getHistoryDetail, downloadOriginal } from '../services/excelService.js';
import { fmtDateTime } from '../../../utils/format.jsx';

const STRAT = { skip: 'Skip existing', update: 'Update existing', add: 'Add to stock' };
export default function ImportHistory({ refreshKey }) {
  const [page, setPage] = useState(1); const [open, setOpen] = useState(null);
  const { data, meta, loading, error, reload } = useFetch(() => getHistory({ page, limit: 15 }), [page, refreshKey]);
  const detail = useFetch(() => getHistoryDetail(open), [open], { enabled: !!open });
  const dl = async (id) => { try { saveBlob(await downloadOriginal(id), 'original-rows.xlsx'); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <div className="card overflow-hidden">
      <DataTable rows={data || []} loading={loading} error={error} onRetry={reload} onRowClick={(r) => setOpen(r.id)} columns={[
        { key: 'file_name', header: 'File', render: (r) => <b>{r.file_name}</b> }, { key: 'created_at', header: 'Imported', render: (r) => fmtDateTime(r.created_at) },
        { key: 'imported_by_name', header: 'Imported by' }, { key: 'duplicate_strategy', header: 'Duplicates', render: (r) => STRAT[r.duplicate_strategy] },
        { key: 'total_rows', header: 'Rows', align: 'right' }, { key: 'success_rows', header: 'Successful', align: 'right', render: (r) => <span className="text-success font-semibold">{r.success_rows}</span> },
        { key: 'failed_rows', header: 'Failed', align: 'right', render: (r) => <span className={r.failed_rows ? 'text-danger font-semibold' : ''}>{r.failed_rows}</span> }, { key: 'skipped_rows', header: 'Skipped', align: 'right' }]} />
      <Pagination meta={meta} onPage={setPage} />
      <Modal open={!!open} onClose={() => setOpen(null)} size="lg" title={detail.data?.file_name || 'Import details'}
        footer={<button className="btn-secondary" onClick={() => dl(open)}><Download className="h-4 w-4" />Download original rows</button>}>
        {detail.data && (detail.data.errors.length === 0 ? <p className="text-ink-muted">No row errors were recorded for this import.</p> : (
          <DataTable rows={detail.data.errors} rowKey="row_number" columns={[{ key: 'row_number', header: 'Row' }, { key: 'message', header: 'Problem', render: (r) => <span className="text-danger">{r.message}</span> },
            { key: 'row_data', header: 'Original values', render: (r) => <span className="text-xs text-ink-muted">{Object.values(r.row_data || {}).filter(Boolean).slice(0, 8).join(' · ')}</span> }]} />))}
      </Modal>
    </div>
  );
}
