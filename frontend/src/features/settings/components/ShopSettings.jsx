import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { ConfigField } from '../../../components/common/FormField.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import ErrorState from '../../../components/common/ErrorState.jsx';
import { useFetch } from '../../../hooks/useFetch.js';
import { get, put, errorMessage } from '../../../lib/api.js';

const schema = z.object({
  shop_name: z.string().trim().min(1, 'Shop name is required'), address: z.string().optional(), phone: z.string().optional(),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional(), invoice_footer: z.string().optional(),
  invoice_prefix: z.string().trim().min(1, 'Required').max(10).regex(/^[A-Za-z0-9]+$/, 'Letters and numbers only'), currency: z.string().trim().min(1).max(8),
});
const fields = [
  { name: 'shop_name', label: 'Shop name', required: true }, { name: 'phone', label: 'Phone number' },
  { name: 'address', label: 'Address', span: 2 }, { name: 'email', label: 'Email', type: 'email' },
  { name: 'invoice_prefix', label: 'Invoice number prefix', hint: 'Invoices are numbered like RM-2026-0001' }, { name: 'currency', label: 'Currency code (on PDF)' },
  { name: 'invoice_footer', label: 'Invoice footer text', type: 'textarea', span: 2 },
];

function Form({ data, reload, isAdmin }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: Object.fromEntries(fields.map((f) => [f.name, data[f.name] ?? ''])) });
  const [methods, setMethods] = useState(data.payment_methods || []); const [m, setM] = useState('');
  const save = async (v) => { try { await put('/settings', { ...v, payment_methods: methods }); toast.success('Settings saved'); reload(); } catch (e) { toast.error(errorMessage(e)); } };
  return (
    <form onSubmit={handleSubmit(save)} className="grid lg:grid-cols-2 gap-5 items-start" noValidate>
      <div className="card card-pad">
        <h3 className="font-semibold mb-4">Shop details & invoice</h3>
        {!isAdmin && <p className="mb-4 rounded-lg bg-warning-soft text-warning px-3 py-2 text-[13px]">Only an administrator can change these settings.</p>}
        <fieldset disabled={!isAdmin} className="grid sm:grid-cols-2 gap-4">{fields.map((f) => <ConfigField key={f.name} field={f} register={register} errors={errors} />)}</fieldset>
      </div>
      <div className="space-y-5">
        <div className="card card-pad">
          <h3 className="font-semibold mb-1">Payment methods</h3><p className="text-ink-muted mb-3">Shown when taking payment on an invoice.</p>
          <div className="flex flex-wrap gap-2 mb-3">{methods.map((x) => (
            <span key={x} className="inline-flex items-center gap-1 rounded-full bg-slate-100 pl-3 pr-1.5 py-1">{x}{isAdmin && methods.length > 1 && <button type="button" className="rounded-full hover:bg-slate-200 p-0.5" aria-label={`Remove ${x}`} onClick={() => setMethods(methods.filter((y) => y !== x))}><X className="h-3.5 w-3.5" /></button>}</span>))}</div>
          {isAdmin && <div className="flex gap-2"><input className="input" placeholder="Add payment method" value={m} onChange={(e) => setM(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (m.trim() && !methods.includes(m.trim())) { setMethods([...methods, m.trim()]); setM(''); } } }} />
            <button type="button" className="btn-secondary" onClick={() => { if (m.trim() && !methods.includes(m.trim())) { setMethods([...methods, m.trim()]); setM(''); } }}>Add</button></div>}
        </div>
        {isAdmin && <button className="btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save settings'}</button>}
      </div>
    </form>
  );
}
export default function ShopSettings({ isAdmin }) {
  const { data, loading, error, reload } = useFetch(() => get('/settings'), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <LoadingSpinner />;
  const settingsData = data || {
  shop_name: 'Raza Motors',
  address: '',
  phone: '',
  email: '',
  invoice_footer: '',
  invoice_prefix: 'GD',
  currency: 'PKR',
  payment_methods: [],
};

return <Form data={settingsData} reload={reload} isAdmin={isAdmin} />;
}
