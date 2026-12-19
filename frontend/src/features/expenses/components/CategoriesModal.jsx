import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/common/Modal.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get, post, put, errorMessage } from '../../../lib/api.js';

/** Configurable expense categories: add, rename, deactivate. */
export default function CategoriesModal({ onClose }) {
  const { data, reload } = useFetch(() => get('/expenses/categories'), []);
  const [name, setName] = useState('');
  const run = async (fn, msg) => { try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <Modal open onClose={onClose} title="Expense categories" size="sm">
      <form className="flex gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(async () => { await post('/expenses/categories', { name }); setName(''); }, 'Category added'); }}>
        <input className="input" placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn-primary">Add</button>
      </form>
      <ul className="divide-y divide-line">
        {(data || []).map((c) => (
          <li key={c.id} className="flex items-center justify-between py-2">
            <span className={c.is_active ? '' : 'text-ink-faint line-through'}>{c.name}</span>
            <button className="btn-ghost btn-sm" onClick={() => run(() => put(`/expenses/categories/${c.id}`, { is_active: !c.is_active }), c.is_active ? 'Category hidden' : 'Category restored')}>{c.is_active ? 'Hide' : 'Restore'}</button>
          </li>))}
      </ul>
    </Modal>
  );
}
