import { useState } from 'react';
import toast from 'react-hot-toast';
import DataTable from '../../../components/common/DataTable.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get, post, put, errorMessage } from '../../../lib/api.js';

export default function PartnerSettings() {
  const partners = useFetch(() => get('/partners'), []);
  const godowns = useFetch(() => get('/godowns'), []);
  const [edit, setEdit] = useState({}); const [name, setName] = useState('');
  const run = async (fn, msg, after) => { try { await fn(); toast.success(msg); after.reload(); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Partners</h3><p className="text-xs text-ink-muted">Partner names are internal only and never appear on customer invoices.</p></div>
        <DataTable rows={partners.data || []} loading={partners.loading} columns={[
          { key: 'name', header: 'Name', render: (r) => (edit[r.id] !== undefined
            ? <input className="input !h-8" value={edit[r.id]} autoFocus onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') run(async () => { await put(`/partners/${r.id}`, { name: edit[r.id] }); setEdit({}); }, 'Partner renamed', partners); }} />
            : <b>{r.name}</b>) },
          { key: 's', header: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
          { key: 'a', header: '', align: 'right', render: (r) => (<div className="flex justify-end gap-1">
            {edit[r.id] !== undefined ? <button className="btn-primary btn-sm" onClick={() => run(async () => { await put(`/partners/${r.id}`, { name: edit[r.id] }); setEdit({}); }, 'Partner renamed', partners)}>Save</button>
              : <button className="btn-ghost btn-sm" onClick={() => setEdit({ [r.id]: r.name })}>Rename</button>}
            <button className="btn-ghost btn-sm" onClick={() => run(() => put(`/partners/${r.id}`, { is_active: !r.is_active }), r.is_active ? 'Partner deactivated' : 'Partner activated', partners)}>{r.is_active ? 'Deactivate' : 'Activate'}</button></div>) }]} />
        <form className="p-4 border-t border-line flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(async () => { await post('/partners', { name }); setName(''); }, 'Partner added', partners); }}>
          <input className="input" placeholder="New partner name" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn-primary">Add</button></form>
      </div>
      <div className="card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-line"><h3 className="font-semibold">Godowns</h3></div>
        <DataTable rows={godowns.data || []} loading={godowns.loading} columns={[{ key: 'name', header: 'Name', render: (r) => <b>{r.name}</b> }, { key: 'total_qty', header: 'Units', align: 'right' },
          { key: 's', header: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
          { key: 'a', header: '', align: 'right', render: (r) => <button className="btn-ghost btn-sm" onClick={() => run(() => put(`/godowns/${r.id}`, { is_active: !r.is_active }), 'Godown updated', godowns)}>{r.is_active ? 'Deactivate' : 'Activate'}</button> }]} />
      </div>
    </div>
  );
}
