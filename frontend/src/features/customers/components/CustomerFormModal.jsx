import { useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import { post, put, errorMessage } from '../../../lib/api.js';

const fields = [
  { name: 'name', label: 'Customer name', required: true }, { name: 'phone', label: 'Phone number' },
  { name: 'email', label: 'Email (optional)', type: 'email' }, { name: 'address', label: 'Address (optional)' },
  { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
];
const schema = z.object({ name: z.string().trim().min(1, 'Name is required'), phone: z.string().optional(), email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional(), address: z.string().optional(), notes: z.string().optional() });

/** Add or edit a customer. `customer` present = edit. onDone receives the saved customer. */
export default function CustomerFormModal({ customer, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const submit = async (v) => {
    setBusy(true);
    try {
      const r = customer ? await put(`/customers/${customer.id}`, v) : await post('/customers', v);
      toast.success(customer ? 'Customer updated' : 'Customer added'); onDone(r.data);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const dv = Object.fromEntries(fields.map((f) => [f.name, customer?.[f.name] ?? '']));
  return (
    <Modal open onClose={onClose} title={customer ? 'Edit customer' : 'Add customer'}>
      <EntityForm fields={fields} schema={schema} defaultValues={dv} onSubmit={submit} onCancel={onClose} busy={busy} />
    </Modal>
  );
}
