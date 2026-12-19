import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Pencil, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import Modal from '../../../components/common/Modal.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get, errorMessage } from '../../../lib/api.js';
import { validateRows, importRows, previewFile } from '../services/excelService.js';
import RowFixModal from './RowFixModal.jsx';
import { fmtNum } from '../../../utils/format.jsx';

const STRATEGIES = [
  { v: 'skip', title: 'Skip existing', text: 'Keep current stock exactly as it is. Only records that are not in the system yet are added.' },
  { v: 'update', title: 'Update existing', text: 'For matching records, replace rate, cost, locations and set the quantities to the values in the file.' },
  { v: 'add', title: 'Add to existing stock', text: 'For matching records, ADD the file quantities to current stock (e.g. new stock arrived). Rate and cost come from the file.' },
];
const FILTERS = [['all', 'All rows'], ['new', 'New'], ['dup', 'Duplicates'], ['invalid', 'Invalid'], ['warn', 'With warnings'], ['skipped', 'Skipped']];

export default function ImportReview({ file, preview, onPreview, onDone, onReset }) {
  const [rows, setRows] = useState(preview.rows);
  const [summary, setSummary] = useState(preview.summary);
  const [mapping, setMapping] = useState(preview.mapping);
  const [showMap, setShowMap] = useState(preview.unmappedRequired.length > 0);
  const [strategy, setStrategy] = useState('skip');
  const [skipped, setSkipped] = useState(() => new Set(preview.rows.filter((r) => r.status === 'invalid').map((r) => r.rowNumber)));
  const [filter, setFilter] = useState('all'); const [page, setPage] = useState(1);
  const [fix, setFix] = useState(null); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const partners = useFetch(() => get('/partners'), []);

  const shown = useMemo(() => rows.filter((r) => ({
    all: true, new: r.status === 'new', dup: r.status.startsWith('duplicate'), invalid: r.status === 'invalid',
    warn: r.warnings.length > 0 && r.status !== 'invalid', skipped: skipped.has(r.rowNumber),
  }[filter])), [rows, filter, skipped]);
  const pageSize = 50; const pageRows = shown.slice((page - 1) * pageSize, page * pageSize);
  const meta = { page, limit: pageSize, total: shown.length, totalPages: Math.max(1, Math.ceil(shown.length / pageSize)) };

  const effective = rows.filter((r) => !skipped.has(r.rowNumber) && r.status !== 'invalid');
  const willNew = effective.filter((r) => r.status === 'new').length;
  const willDup = effective.length - willNew;
  const toggleSkip = (n) => setSkipped((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });

  const applyFix = async (rowNumber, data) => {
    try {
      const next = rows.map((r) => (r.rowNumber === rowNumber ? { ...r, data } : r));
      const res = (await validateRows(next.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw, data: r.data })))).data;
      setRows(res.rows); setSummary(res.summary);
      setSkipped((s) => { const x = new Set(s); const fixed = res.rows.find((r) => r.rowNumber === rowNumber); if (fixed.status !== 'invalid') x.delete(rowNumber); return x; });
      setFix(null);
      toast.success('Row re-checked');
    } catch (e) { toast.error(errorMessage(e)); }
  };
  const remap = async () => {
    setBusy(true);
    try {
      const p = (await previewFile(file, mapping)).data;
      onPreview(p); setRows(p.rows); setSummary(p.summary); setMapping(p.mapping);
      setSkipped(new Set(p.rows.filter((r) => r.status === 'invalid').map((r) => r.rowNumber))); setShowMap(p.unmappedRequired.length > 0);
      toast.success('File re-read with your column mapping');
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const run = async () => {
    setBusy(true);
    try {
      const res = await importRows({ fileName: preview.fileName, strategy, mapping, rows: rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw, data: r.data, skip: skipped.has(r.rowNumber) || r.status === 'invalid' })) });
      setConfirm(false); onDone(res.data);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  const cols = [
    { key: 'rowNumber', header: 'Row' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'item_code', header: 'Item code', render: (r) => <b>{r.data.item_code || '—'}</b> },
    { key: 'partner', header: 'Partner', render: (r) => r.data.partner || '—' },
    { key: 'description', header: 'Description', render: (r) => r.data.description || '—' },
    { key: 'brand', header: 'Brand', render: (r) => r.data.brand || '—' }, { key: 'type', header: 'Type', render: (r) => r.data.type || '—' },
    { key: 'gen', header: 'Genuine no.', render: (r) => r.data.gen_number || '—' },
    { key: 'rate', header: 'Rate', align: 'right', render: (r) => r.data.rate ?? '—' }, { key: 'cost', header: 'Cost', align: 'right', render: (r) => r.data.cost ?? '—' },
    { key: 'qty', header: 'Shop qty', align: 'right', render: (r) => r.data.quantity ?? '—' }, { key: 'gq', header: 'Godown qty', align: 'right', render: (r) => r.data.godown_qty ?? '—' },
    { key: 'issues', header: 'Issues', className: 'min-w-[220px]', render: (r) => (
      <div className="text-xs space-y-0.5">
        {r.errors.map((e) => <p key={e} className="text-danger font-medium">{e}</p>)}
        {r.status === 'duplicate_db' && r.existing && <p className="text-warning">In system now: shop {r.existing.shop_qty}, godown {r.existing.godown_qty}</p>}
        {r.status === 'duplicate_file' && <p className="text-warning">Same as row {r.duplicateOfRow}</p>}
        {r.warnings.slice(0, 3).map((w) => <p key={w} className="text-ink-muted">{w}</p>)}
      </div>) },
    { key: 'skip', header: 'Skip', render: (r) => <input type="checkbox" className="h-4 w-4 rounded" checked={skipped.has(r.rowNumber) || r.status === 'invalid'} disabled={r.status === 'invalid'} onChange={() => toggleSkip(r.rowNumber)} aria-label={`Skip row ${r.rowNumber}`} /> },
    { key: 'fix', header: '', render: (r) => <button className="btn-ghost btn-sm" onClick={() => setFix(r)}><Pencil className="h-3.5 w-3.5" />{r.status === 'invalid' ? 'Fix' : 'Edit'}</button> },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[['Rows read', summary.total, 'text-ink'], ['New', summary.new, 'text-success'], ['Already in system', summary.duplicateDb, 'text-warning'], ['Repeated in file', summary.duplicateFile, 'text-warning'], ['Invalid', summary.invalid, 'text-danger']].map(([l, v, c]) => (
          <div key={l} className="card card-pad !py-3"><p className="text-xs text-ink-muted">{l}</p><p className={`text-xl font-semibold tnum ${c}`}>{fmtNum(v)}</p></div>))}
      </div>

      <div className="card overflow-hidden">
        <button className="w-full flex items-center justify-between px-5 py-3.5 text-left" onClick={() => setShowMap(!showMap)}>
          <span className="font-semibold">Column mapping {preview.unmappedRequired.length > 0 && <span className="ml-2 text-danger text-xs font-medium">Required columns not found: {preview.unmappedRequired.join(', ')}</span>}</span>
          {showMap ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showMap && (
          <div className="px-5 pb-5 border-t border-line pt-4">
            <p className="text-ink-muted mb-3">Headers were matched automatically (misspellings like “DISCRIPTION” are recognised). Change any that are wrong, then re-read the file.</p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {preview.fields.map((f) => (
                <div key={f.key}><label className="label">{f.label}{f.required && <span className="text-danger"> *</span>}</label>
                  <select className="input" value={mapping[f.key] ?? ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">— not in file —</option>{preview.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></div>))}
            </div>
            <button className="btn-secondary mt-4" onClick={remap} disabled={busy}><RefreshCw className="h-4 w-4" />Re-read file with this mapping</button>
          </div>)}
      </div>

      <div className="card card-pad">
        <h3 className="font-semibold mb-1">When a record already exists</h3>
        <p className="text-ink-muted mb-3">A record is the same when item code, partner, brand, type and genuine number all match. Anything that differs is imported as a separate record. Nothing is overwritten silently.</p>
        <div className="grid md:grid-cols-3 gap-3">
          {STRATEGIES.map((s) => (
            <label key={s.v} className={`cursor-pointer rounded-lg border p-3 ${strategy === s.v ? 'border-primary bg-primary-soft' : 'border-line hover:bg-slate-50'}`}>
              <div className="flex items-center gap-2"><input type="radio" name="strategy" checked={strategy === s.v} onChange={() => setStrategy(s.v)} /><span className="font-semibold">{s.title}</span></div>
              <p className="text-xs text-ink-muted mt-1.5">{s.text}</p>
            </label>))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-3 flex flex-wrap gap-1.5 border-b border-line">
          {FILTERS.map(([k, l]) => <button key={k} onClick={() => { setFilter(k); setPage(1); }} className={`px-3 h-8 rounded-full text-[13px] font-medium ${filter === k ? 'bg-primary text-white' : 'bg-slate-100 text-ink-muted hover:text-ink'}`}>{l}</button>)}
        </div>
        <DataTable columns={cols} rows={pageRows} rowKey="rowNumber" dense />
        <Pagination meta={meta} onPage={setPage} />
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 card card-pad sticky bottom-3 shadow-pop">
        <p><b>{effective.length}</b> row(s) will be imported ({willNew} new, {willDup} existing handled by “{STRATEGIES.find((s) => s.v === strategy).title}”) · <b>{rows.length - effective.length}</b> skipped</p>
        <div className="flex gap-2"><button className="btn-secondary" onClick={onReset}>Choose another file</button><button className="btn-primary" disabled={!effective.length || busy} onClick={() => setConfirm(true)}>Review & import</button></div>
      </div>

      {fix && <RowFixModal row={fix} fields={preview.fields} partners={partners.data || []} onClose={() => setFix(null)} onSave={(d) => applyFix(fix.rowNumber, d)} />}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Confirm import" size="sm"
        footer={<><button className="btn-secondary" onClick={() => setConfirm(false)} disabled={busy}>Go back</button><button className="btn-primary" onClick={run} disabled={busy}>{busy ? 'Importing…' : `Import ${effective.length} rows`}</button></>}>
        <ul className="space-y-1.5">
          <li><b>{willNew}</b> new stock record(s) will be created</li>
          <li><b>{willDup}</b> existing record(s): <b>{STRATEGIES.find((s) => s.v === strategy).title.toLowerCase()}</b></li>
          <li><b>{rows.length - effective.length}</b> row(s) skipped ({summary.invalid} invalid)</li>
        </ul>
        <div className="mt-4 flex gap-2 rounded-lg bg-slate-50 p-3 text-[13px] text-ink-muted"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /><span>Every stock change is logged as a movement. The original Excel rows are saved with this import, and can be downloaded later from the history.</span></div>
      </Modal>
    </div>
  );
}
