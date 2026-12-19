import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import Modal from '../../../components/common/Modal.jsx';
import { ConfigField } from '../../../components/common/FormField.jsx';
import { createProduct } from '../services/productService.js';
import { addLine } from '../../inventory/services/inventoryService.js';
import { errorMessage } from '../../../lib/api.js';

const num = (label) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`);
const int = (label) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).int(`${label} must be a whole number`).min(0, `${label} cannot be negative`);
const base = {
  partner_id: z.string().min(1, 'Select a partner'), part2: z.string().optional(), rate: num('Rate'), cost: num('Cost'),
  shop_qty: int('Shop quantity'), shop_location: z.string().optional(), godown_qty: int('Godown quantity'), godown_location: z.string().optional(),
  vendor_id: z.string().optional(), min_stock: int('Low-stock level'),
};
const productPart = {
  item_code: z.string().trim().min(1, 'Item code is required'), description: z.string().optional(), brand: z.string().optional(), gen_number: z.string().optional(),
  type: z.string().optional(), size_id: z.string().optional(), size_od: z.string().optional(), size_wt: z.string().optional(), size_th: z.string().optional(),
};
const clean = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v]));

/** mode="create": new product + first partner stock line. mode="line": add another partner's stock line to an existing product. */
export default function ProductFormModal({ mode = 'create', productId, lookups, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const schema = z.object(mode === 'create' ? { ...productPart, ...base } : base);
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema), defaultValues: { rate: 0, cost: 0, shop_qty: 0, godown_qty: 0, min_stock: 10, partner_id: '' },
  });
  const F = (name, label, extra = {}) => <ConfigField key={name} field={{ name, label, ...extra }} register={register} errors={errors} />;
  const partnerOpts = lookups.partners.map((p) => ({ value: p.id, label: p.name }));
  const vendorOpts = lookups.vendors.map((v) => ({ value: v.id, label: v.name }));

  const submit = async (v) => {
    setBusy(true);
    try {
      const body = clean(v);
      if (mode === 'create') { const r = await createProduct(body); toast.success(r.data.product_reused ? 'Stock record added to the existing product' : 'Product created'); }
      else { await addLine({ ...body, product_id: productId }); toast.success('Stock record added'); }
      onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={mode === 'create' ? 'Add product' : 'Add partner stock record'}
      subtitle={mode === 'create' ? 'Item code + brand + type + genuine number identify a product; each partner keeps their own stock line.' : 'The same product held by another partner, with its own quantity, cost and rate.'}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={handleSubmit(submit)} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        {mode === 'create' && (
          <section>
            <h3 className="font-semibold mb-3">Product details</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              {F('item_code', 'Item code', { required: true })}{F('description', 'Description')}
              {F('brand', 'Brand')}{F('type', 'Type')}
              {F('gen_number', 'Genuine type & number', { span: 2, placeholder: 'e.g. 80327-32478' })}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">{F('size_id', 'ID')}{F('size_od', 'OD')}{F('size_wt', 'WT')}{F('size_th', 'TH')}</div>
          </section>)}
        <section>
          <h3 className="font-semibold mb-3">Partner stock</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            {F('partner_id', 'Partner', { type: 'select', options: partnerOpts, required: true })}{F('part2', 'PART2')}
            {F('rate', 'Selling rate', { type: 'number', step: '0.01' })}{F('cost', 'Cost', { type: 'number', step: '0.01' })}
            {F('shop_qty', 'Shop quantity', { type: 'number', step: '1' })}{F('shop_location', 'Shop location')}
            {F('godown_qty', 'Godown quantity', { type: 'number', step: '1' })}{F('godown_location', 'Godown location')}
            {F('vendor_id', 'Vendor (optional)', { type: 'select', options: vendorOpts, placeholderOption: '— none —' })}{F('min_stock', 'Low-stock level', { type: 'number', step: '1' })}
          </div>
        </section>
      </form>
    </Modal>
  );
}
