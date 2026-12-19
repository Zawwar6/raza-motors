import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import { previewFile, downloadTemplate } from '../services/excelService.js';
import ImportReview from '../components/ImportReview.jsx';
import ImportHistory from '../components/ImportHistory.jsx';
import { saveBlob, errorMessage } from '../../../lib/api.js';

export default function ExcelImportPage() {
  const [tab, setTab] = useState('import');
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(null); const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false); const [drag, setDrag] = useState(false); const [hist, setHist] = useState(0);
  const input = useRef(null);

  const pick = async (f) => {
    if (!f) return;
    if (!/\.(xlsx|xls)$/i.test(f.name)) return toast.error('Please choose an .xlsx or .xls file');
    setLoading(true);
    try { const r = await previewFile(f); setFile(f); setPreview(r.data); setResult(null); }
    catch (e) { toast.error(errorMessage(e)); } finally { setLoading(false); }
  };
  const reset = () => { setFile(null); setPreview(null); setResult(null); };
  const template = async () => { try { saveBlob(await downloadTemplate(), 'raza-motors-inventory-template.xlsx'); } catch (e) { toast.error(errorMessage(e)); } };

  return (
    <>
      <PageHeader title="Excel import" description="Bring your existing inventory sheets into the system. You review everything before anything is saved."
        actions={<button className="btn-secondary" onClick={template}><Download className="h-4 w-4" />Download template</button>} />
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'import', label: 'New import' }, { value: 'history', label: 'Import history' }]} /></div>
      {tab === 'history' ? <ImportHistory refreshKey={hist} /> : loading ? <LoadingSpinner label="Reading and checking your file…" /> : result ? (
        <div className="card card-pad max-w-2xl mx-auto">
          <div className="flex items-center gap-3"><CheckCircle2 className="h-8 w-8 text-success" /><div><h2 className="text-lg font-semibold">Import finished</h2><p className="text-ink-muted">{result.fileName}</p></div></div>
          <div className="grid grid-cols-4 gap-3 my-5 text-center">
            {[['Successful', result.success, 'text-success'], ['Created', result.created, ''], ['Updated', result.updated, ''], ['Failed', result.failed, 'text-danger'], ['Skipped', result.skipped, 'text-ink-muted']].slice(0, 5).map(([l, v, c]) => (
              <div key={l} className="rounded-lg bg-slate-50 py-3"><p className={`text-xl font-semibold ${c}`}>{v}</p><p className="text-xs text-ink-muted">{l}</p></div>))}
          </div>
          {result.errors.length > 0 && <div className="mb-4"><p className="font-semibold mb-2 text-danger">Rows that could not be imported</p>
            <DataTable dense rows={result.errors} rowKey="rowNumber" columns={[{ key: 'rowNumber', header: 'Row' }, { key: 'message', header: 'Problem' }]} /></div>}
          <div className="flex gap-2"><Link to="/inventory" className="btn-primary">View inventory</Link><button className="btn-secondary" onClick={() => { reset(); setHist((n) => n + 1); }}>Import another file</button><button className="btn-ghost" onClick={() => { setTab('history'); setHist((n) => n + 1); }}>See history</button></div>
        </div>
      ) : preview ? (
        <ImportReview file={file} preview={preview} onPreview={setPreview} onReset={reset} onDone={(r) => { setResult(r); setHist((n) => n + 1); }} />
      ) : (
        <div className="max-w-3xl mx-auto">
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
            onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-12 text-center transition-colors ${drag ? 'border-primary bg-primary-soft' : 'border-line-strong bg-white hover:bg-slate-50'}`}>
            <UploadCloud className="h-10 w-10 mx-auto text-primary" />
            <p className="mt-3 font-semibold text-base">Drop your Excel file here, or click to browse</p>
            <p className="text-ink-muted mt-1">.xlsx or .xls · up to 25 MB · the first sheet is read</p>
            <input ref={input} type="file" accept=".xlsx,.xls" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
          </div>
          <div className="card card-pad mt-5">
            <h3 className="font-semibold flex items-center gap-2"><FileSpreadsheet className="h-4 w-4 text-primary" />Expected columns</h3>
            <p className="text-ink-muted mt-2 leading-6">ITEM CODE · PARTNERS · DESCRIPTION · BRAND · GEN TYPE AND NUMBER · TYPE · ID · OD · WT · TH · PART2 · RATE · QTY · LOCATION · COST · VENDOR · GODOWN QTY · GODOWN LOCATION</p>
            <p className="text-xs text-ink-muted mt-2">Common misspellings and extra spaces are handled, and you can fix the mapping on the next screen. Partner names must match an existing partner (Salman, Zawwar, Irfan).</p>
          </div>
        </div>)}
    </>
  );
}
