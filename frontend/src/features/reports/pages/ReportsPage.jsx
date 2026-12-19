import { useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { get, blob, saveBlob, errorMessage } from '../../../lib/api.js';
import { fmtDate, fmtMoney, fmtNum } from '../../../utils/format.jsx';

const RANGES = [{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }, { value: 'last_7_days', label: 'Last 7 days' }, { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' }, { value: 'prev_month', label: 'Previous month' }, { value: 'this_year', label: 'This year' }, { value: 'custom', label: 'Custom range' }];
const cell = (c, v) => (v === null || v === undefined || v === '' ? '—' : c.type === 'money' ? fmtMoney(v) : c.type === 'number' ? fmtNum(v) : v);

export default function ReportsPage() {
  const catalog = useFetch(() => get('/reports'), []);
  const [key, setKey] = useState('daily_sales');
  const [f, setF] = useState({ range: 'this_month' });
  const [partnerId, setPartnerId] = useState(''); const [q, setQ] = useState(''); const [groupBy, setGroupBy] = useState('month'); const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const partners = useFetch(() => get('/partners'), []);
  const def = (catalog.data || []).find((r) => r.key === key);
  const params = { ...(def?.noDates ? {} : { range: f.range, from: f.range === 'custom' ? f.from : undefined, to: f.range === 'custom' ? f.to : undefined }), partnerId, q: dq, groupBy: def?.groupable ? groupBy : undefined };
  const ready = !!def && (def.noDates || f.range !== 'custom' || (!!f.from && !!f.to));
  const rep = useFetch(() => get(`/reports/${key}`, params), [key, JSON.stringify(params)], { enabled: ready });
  const printRef = useRef(null);
  const print = useReactToPrint({ contentRef: printRef, documentTitle: def?.title || 'Report' });
  const [busy, setBusy] = useState('');
  const exportAs = async (format) => {
    setBusy(format);
    try { saveBlob(await blob(`/reports/${key}`, { ...params, format }), `${key}.${format}`); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(''); }
  };
  const r = rep.data; const pageSize = 100;
  const rows = r ? r.rows.slice((page - 1) * pageSize, page * pageSize) : [];
  const meta = r ? { page, limit: pageSize, total: r.rows.length, totalPages: Math.max(1, Math.ceil(r.rows.length / pageSize)) } : null;
  const choose = (k) => { setKey(k); setPage(1); };

  return (
    <>
      <PageHeader title="Reports" description="Revenue, collected cash and receivables are kept separate. Profit uses the cost saved on each invoice at the time of sale."
        actions={<>
          <button className="btn-secondary" onClick={() => exportAs('xlsx')} disabled={!r || !!busy}><FileSpreadsheet className="h-4 w-4" />{busy === 'xlsx' ? 'Preparing…' : 'Excel'}</button>
          <button className="btn-secondary" onClick={() => exportAs('pdf')} disabled={!r || !!busy}><FileDown className="h-4 w-4" />{busy === 'pdf' ? 'Preparing…' : 'PDF'}</button>
          <button className="btn-primary" onClick={print} disabled={!r}><Printer className="h-4 w-4" />Print</button></>} />
      <div className="grid lg:grid-cols-[250px_1fr] gap-5 items-start">
        <nav className="card p-2 lg:sticky lg:top-24" aria-label="Reports">
          {(catalog.data || []).map((c) => (
            <button key={c.key} onClick={() => choose(c.key)} className={`w-full text-left rounded-lg px-3 py-2 ${key === c.key ? 'bg-primary-soft text-primary' : 'hover:bg-slate-50'}`}>
              <p className="font-medium">{c.title}</p><p className={`text-xs ${key === c.key ? 'text-primary/80' : 'text-ink-muted'}`}>{c.description}</p></button>))}
        </nav>
        <div className="space-y-4 min-w-0">
          <div className="card card-pad flex flex-wrap items-center gap-2">
            {!def?.noDates && <DateRangeFilter value={f} onChange={(v) => { setF(v); setPage(1); }} ranges={RANGES} />}
            <select className="input !w-auto" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); setPage(1); }} aria-label="Partner"><option value="">All partners</option>{(partners.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            {def?.groupable && <select className="input !w-auto" value={groupBy} onChange={(e) => setGroupBy(e.target.value)} aria-label="Group by"><option value="day">By day</option><option value="month">By month</option><option value="year">By year</option></select>}
            <SearchInput className="w-full sm:w-64" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Filter by item code / text" />
          </div>
          <div ref={printRef} className="card overflow-hidden print:shadow-none print:border-0">
            {!r ? (rep.error ? <p className="p-6 text-danger">{rep.error}</p> : <LoadingSpinner />) : (<>
              <div className="px-5 py-4 border-b border-line">
                <h2 className="text-base font-semibold">{r.title}</h2>
                <p className="text-xs text-ink-muted mt-0.5">Raza Motors{r.filters?.from && !def?.noDates ? ` · ${fmtDate(r.filters.from)} – ${fmtDate(r.filters.to)}` : ''}{partnerId ? ` · ${partners.data?.find((p) => p.id === partnerId)?.name}` : ''}</p>
              </div>
              {r.summary?.length > 0 && <div className="flex flex-wrap gap-x-8 gap-y-2 px-5 py-3 bg-slate-50 border-b border-line">{r.summary.map((s) => <div key={s.label}><p className="text-xs text-ink-muted">{s.label}</p><p className="font-semibold tnum">{s.type === 'money' ? fmtMoney(s.value) : fmtNum(s.value)}</p></div>)}</div>}
              <DataTable dense rows={rows} loading={rep.loading} rowKey={(_, i) => i}
                empty={<EmptyState title="No data for this selection" message="Try a wider date range or remove filters." />}
                columns={r.columns.map((c) => ({ key: c.key, header: c.label, align: c.type === 'money' || c.type === 'number' ? 'right' : undefined, render: (row) => cell(c, row[c.key]) }))} />
              <Pagination meta={meta} onPage={setPage} />
            </>)}
          </div>
        </div>
      </div>
    </>
  );
}
