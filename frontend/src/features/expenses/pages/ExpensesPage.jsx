import { useState } from 'react';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { PageHeader } from '../../../components/layout/PageContainer.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import SearchInput from '../../../components/common/SearchInput.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import KpiCard from '../../../components/common/KpiCard.jsx';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import Tabs from '../../../components/common/Tabs.jsx';
import { useDebounce, useFetch } from '../../../hooks/useFetch.js';
import { get, post, put, del, errorMessage } from '../../../lib/api.js';
import { fmtDate, fmtMoney, todayStr } from '../../../utils/format.jsx';
import CategoriesModal from '../components/CategoriesModal.jsx';

const schema = z.object({
  title: z.string().trim().min(1, 'Title is required'), category_id: z.string().optional(), amount: z.coerce.number({ invalid_type_error: 'Enter an amount' }).gt(0, 'Amount must be greater than zero'),
  expense_date: z.string().min(1, 'Pick a date'), payment_method: z.string().optional(), description: z.string().optional(),
});

export default function ExpensesPage() {
  const [q, setQ] = useState(''); const [categoryId, setCategoryId] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [page, setPage] = useState(1); const [modal, setModal] = useState(null); const [busy, setBusy] = useState(false); const [view, setView] = useState('list'); const [group, setGroup] = useState('day');
  const dq = useDebounce(q);
  const reset = (fn) => (v) => { fn(v); setPage(1); };
  const cats = useFetch(() => get('/expenses/categories'), []);
  const settings = useFetch(() => get('/settings'), []);
  const list = useFetch(() => get('/expenses', { q: dq, categoryId, from, to, page, limit: 25 }), [dq, categoryId, from, to, page]);
  const summary = useFetch(() => get('/expenses/summary', { groupBy: group, from, to }), [group, from, to], { enabled: view === 'summary' });
  const reload = () => { list.reload(); summary.reload(); };
  const catOpts = (cats.data || []).filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name }));
  const methods = (settings.data?.payment_methods || ['Cash']).map((m) => ({ value: m, label: m }));
  const fields = [
    { name: 'title', label: 'Expense title', required: true, span: 2 }, { name: 'category_id', label: 'Category', type: 'select', options: catOpts, placeholderOption: 'Uncategorised' },
    { name: 'amount', label: 'Amount', type: 'number', step: '0.01', required: true }, { name: 'expense_date', label: 'Date', type: 'date', required: true },
    { name: 'payment_method', label: 'Payment method', type: 'select', options: methods, placeholderOption: '—' }, { name: 'description', label: 'Description', type: 'textarea', span: 2 },
  ];
  const save = async (v) => {
    setBusy(true);
    try {
      const body = { ...v, category_id: v.category_id || null, payment_method: v.payment_method || null };
      modal.expense ? await put(`/expenses/${modal.expense.id}`, body) : await post('/expenses', body);
      toast.success('Expense saved'); setModal(null); reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await del(`/expenses/${modal.expense.id}`); toast.success('Expense deleted'); setModal(null); reload(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); } };
  const dv = modal?.expense ? { ...modal.expense, category_id: modal.expense.category_id || '', payment_method: modal.expense.payment_method || '', description: modal.expense.description || '' } : { title: '', category_id: '', amount: '', expense_date: todayStr(), payment_method: 'Cash', description: '' };
  return (
    <>
      <PageHeader title="Expenses" description="Business expenses reduce net profit in reports and on the dashboard."
        actions={<><button className="btn-secondary" onClick={() => setModal({ type: 'cats' })}><Tags className="h-4 w-4" />Categories</button><button className="btn-primary" onClick={() => setModal({ type: 'form' })}><Plus className="h-4 w-4" />Add expense</button></>} />
      <div className="grid sm:grid-cols-2 gap-4 mb-5"><KpiCard label="Total in current filter" value={fmtMoney(list.meta?.sum)} tone="danger" hint={`${list.meta?.total ?? 0} expense(s)`} /></div>
      <div className="card overflow-hidden">
        <div className="px-4 pt-1"><Tabs value={view} onChange={setView} tabs={[{ value: 'list', label: 'Expense history' }, { value: 'summary', label: 'Daily / monthly totals' }]} /></div>
        <div className="p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_180px_150px_150px] border-b border-line">
          <SearchInput value={q} onChange={reset(setQ)} placeholder="Search title or description" />
          <select className="input" value={categoryId} onChange={(e) => reset(setCategoryId)(e.target.value)} aria-label="Category"><option value="">All categories</option>{(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input type="date" className="input" value={from} onChange={(e) => reset(setFrom)(e.target.value)} aria-label="From" /><input type="date" className="input" value={to} onChange={(e) => reset(setTo)(e.target.value)} aria-label="To" />
        </div>
        {view === 'list' ? (<>
          <DataTable rows={list.data || []} loading={list.loading} error={list.error} onRetry={list.reload} columns={[
            { key: 'expense_date', header: 'Date', render: (r) => fmtDate(r.expense_date) }, { key: 'title', header: 'Title', render: (r) => <b>{r.title}</b> },
            { key: 'category_name', header: 'Category', render: (r) => r.category_name || 'Uncategorised' }, { key: 'payment_method', header: 'Method' }, { key: 'description', header: 'Description' },
            { key: 'amount', header: 'Amount', align: 'right', render: (r) => <b>{fmtMoney(r.amount)}</b> },
            { key: 'a', header: '', align: 'right', render: (r) => (<div className="flex justify-end gap-1"><button className="btn-icon" aria-label="Edit" onClick={() => setModal({ type: 'form', expense: r })}><Pencil className="h-4 w-4" /></button>
              <button className="btn-icon hover:!text-danger" aria-label="Delete" onClick={() => setModal({ type: 'del', expense: r })}><Trash2 className="h-4 w-4" /></button></div>) }]} />
          <Pagination meta={list.meta} onPage={setPage} />
        </>) : (<>
          <div className="px-4 pt-3"><select className="input !w-auto" value={group} onChange={(e) => setGroup(e.target.value)}><option value="day">Daily totals</option><option value="month">Monthly totals</option></select></div>
          <DataTable rows={summary.data || []} loading={summary.loading} error={summary.error} rowKey="period" columns={[{ key: 'period', header: group === 'day' ? 'Date' : 'Month' }, { key: 'count', header: 'Entries', align: 'right' }, { key: 'total', header: 'Total', align: 'right', render: (r) => <b>{fmtMoney(r.total)}</b> }]} />
        </>)}
      </div>
      <Modal open={modal?.type === 'form'} onClose={() => setModal(null)} title={modal?.expense ? 'Edit expense' : 'Add expense'}>
        {modal?.type === 'form' && <EntityForm fields={fields} schema={schema} defaultValues={dv} onSubmit={save} onCancel={() => setModal(null)} busy={busy} />}
      </Modal>
      <ConfirmDialog open={modal?.type === 'del'} danger busy={busy} title="Delete expense?" confirmLabel="Delete" onCancel={() => setModal(null)} onConfirm={remove} message={`“${modal?.expense?.title}” (${fmtMoney(modal?.expense?.amount)}) will be removed and profit figures will change.`} />
      {modal?.type === 'cats' && <CategoriesModal onClose={() => { setModal(null); cats.reload(); }} />}
    </>
  );
}
