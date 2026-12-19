import { useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import { post, put, errorMessage } from '../../../lib/api.js';

const fields = [
  { name: 'name', label: 'Vendor name', required: true }, { name: 'contact_person', label: 'Contact person' },
  { name: 'phone', label: 'Phone number' }, { name: 'email', label: 'Email', type: 'email' },
  { name: 'address', label: 'Address', span: 2 }, { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
];
const schema = z.object({ name: z.string().trim().min(1, 'Name is required'), contact_person: z.string().optional(), phone: z.string().optional(),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional(), address: z.string().optional(), notes: z.string().optional() });

export default function VendorFormModal({ vendor, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const submit = async (v) => {
    setBusy(true);
    try { vendor ? await put(`/vendors/${vendor.id}`, v) : await post('/vendors', v); toast.success(vendor ? 'Vendor updated' : 'Vendor added'); onDone(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={vendor ? 'Edit vendor' : 'Add vendor'}>
      <EntityForm fields={fields} schema={schema} defaultValues={Object.fromEntries(fields.map((f) => [f.name, vendor?.[f.name] ?? '']))} onSubmit={submit} onCancel={onClose} busy={busy} />
    </Modal>
  );
}
