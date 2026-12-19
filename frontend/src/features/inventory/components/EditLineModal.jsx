import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/common/Modal.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import { updateLine } from '../services/inventoryService.js';
import { errorMessage } from '../../../lib/api.js';

/** Edit rate / cost / PART2 / locations / vendor. Quantities are only changed through stock actions so every change is recorded. */
export default function EditLineModal({ line, lookups, onClose, onDone }) {
  const [v, setV] = useState({ part2: line.part2 || '', rate: line.rate, cost: line.cost, shop_location: line.shop_location || '', vendor_id: line.vendor_id || '', min_stock: line.min_stock, godown_location: line.godown_location || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    try {
      const body = { part2: v.part2, rate: Number(v.rate), cost: Number(v.cost), shop_location: v.shop_location, vendor_id: v.vendor_id || null, min_stock: Number(v.min_stock) };
      if (v.godown_location !== (line.godown_location || '') && lookups.godowns[0]) body.godown_locations = [{ godown_id: lookups.godowns[0].id, location: v.godown_location }];
      await updateLine(line.inventory_id, body);
      toast.success('Stock record updated'); onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Edit stock record" subtitle={`${line.item_code} · ${line.brand || '—'} · ${line.partner_name}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></>}>
      <p className="text-xs text-ink-muted mb-4">Changing rate or cost affects future invoices only. Past invoices keep the price and cost they were sold at.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <FormField label="Selling rate"><input className="input" type="number" min="0" step="0.01" value={v.rate} onChange={set('rate')} /></FormField>
        <FormField label="Cost"><input className="input" type="number" min="0" step="0.01" value={v.cost} onChange={set('cost')} /></FormField>
        <FormField label="PART2"><input className="input" value={v.part2} onChange={set('part2')} /></FormField>
        <FormField label="Vendor"><select className="input" value={v.vendor_id} onChange={set('vendor_id')}><option value="">— none —</option>{lookups.vendors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></FormField>
        <FormField label="Shop location"><input className="input" value={v.shop_location} onChange={set('shop_location')} /></FormField>
        <FormField label="Godown location"><input className="input" value={v.godown_location} onChange={set('godown_location')} /></FormField>
        <FormField label="Low-stock level" hint="Flagged when total stock is at or below this"><input className="input" type="number" min="0" step="1" value={v.min_stock} onChange={set('min_stock')} /></FormField>
      </div>
    </Modal>
  );
}
