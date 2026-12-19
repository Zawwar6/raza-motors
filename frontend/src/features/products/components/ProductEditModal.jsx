import { useState } from 'react';
import toast from 'react-hot-toast';
import { z } from 'zod';
import Modal from '../../../components/common/Modal.jsx';
import EntityForm from '../../../components/common/EntityForm.jsx';
import { updateProduct } from '../services/productService.js';
import { errorMessage } from '../../../lib/api.js';

const fields = [
  { name: 'item_code', label: 'Item code', required: true }, { name: 'description', label: 'Description' },
  { name: 'brand', label: 'Brand' }, { name: 'type', label: 'Type' },
  { name: 'gen_number', label: 'Genuine type & number', span: 2 },
  { name: 'size_id', label: 'ID' }, { name: 'size_od', label: 'OD' }, { name: 'size_wt', label: 'WT' }, { name: 'size_th', label: 'TH' },
];
const schema = z.object({ item_code: z.string().trim().min(1, 'Item code is required'), description: z.string().optional(), brand: z.string().optional(), type: z.string().optional(),
  gen_number: z.string().optional(), size_id: z.string().optional(), size_od: z.string().optional(), size_wt: z.string().optional(), size_th: z.string().optional() });

export default function ProductEditModal({ product, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const submit = async (v) => {
    setBusy(true);
    try { await updateProduct(product.id, v); toast.success('Product updated'); onDone(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const dv = Object.fromEntries(fields.map((f) => [f.name, product[f.name] ?? '']));
  return (
    <Modal open onClose={onClose} title="Edit product" subtitle="Past invoices keep the description they were sold with.">
      <EntityForm fields={fields} schema={schema} defaultValues={dv} onSubmit={submit} onCancel={onClose} busy={busy} />
    </Modal>
  );
}
