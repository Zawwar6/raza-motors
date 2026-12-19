import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/common/Modal.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import { adjustStock } from '../services/inventoryService.js';
import { errorMessage } from '../../../lib/api.js';

/** Stock in / stock out / adjustment on ONE bucket (shop or a godown). Stock-in can be tagged with a vendor and new cost. */
export default function StockAdjustModal({ line, lookups, onClose, onDone }) {
  const [mt, setMt] = useState('stock_in');
  const [loc, setLoc] = useState('shop');
  const [godownId, setGodownId] = useState(lookups.godowns[0]?.id || '');
  const [qty, setQty] = useState('');
  const [sign, setSign] = useState('+');
  const [vendorId, setVendorId] = useState(line.vendor_id || '');
  const [cost, setCost] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const n = Number(qty);
    if (!Number.isInteger(n) || n <= 0) return toast.error('Enter a whole quantity greater than zero');
    setBusy(true);
    try {
      await adjustStock({
        partner_inventory_id: line.inventory_id, location: loc, godown_id: loc === 'godown' ? godownId : undefined, movement_type: mt,
        quantity: mt === 'adjustment' && sign === '-' ? -n : n, vendor_id: mt === 'stock_in' ? vendorId || null : null,
        cost: mt === 'stock_in' && cost !== '' ? Number(cost) : undefined, note: note || undefined,
      });
      toast.success('Stock updated'); onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Adjust stock" subtitle={`${line.item_code} · ${line.brand || '—'} · ${line.partner_name} — Shop ${line.shop_qty}, Godown ${line.godown_qty}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <FormField label="Action"><select className="input" value={mt} onChange={(e) => setMt(e.target.value)}>
          <option value="stock_in">Stock in (purchase / return)</option><option value="stock_out">Stock out (damage / loss)</option><option value="adjustment">Correction (count adjustment)</option></select></FormField>
        <FormField label="Stock bucket"><select className="input" value={loc} onChange={(e) => setLoc(e.target.value)}><option value="shop">Shop</option><option value="godown">Godown</option></select></FormField>
        {loc === 'godown' && <FormField label="Godown"><select className="input" value={godownId} onChange={(e) => setGodownId(e.target.value)}>{lookups.godowns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></FormField>}
        {mt === 'adjustment' && <FormField label="Direction"><select className="input" value={sign} onChange={(e) => setSign(e.target.value)}><option value="+">Increase (+)</option><option value="-">Decrease (−)</option></select></FormField>}
        <FormField label="Quantity" required><input className="input" type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></FormField>
        {mt === 'stock_in' && (<>
          <FormField label="Vendor (optional)"><select className="input" value={vendorId} onChange={(e) => setVendorId(e.target.value)}><option value="">— none —</option>{lookups.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></FormField>
          <FormField label="New cost per unit (optional)" hint={`Current cost: ${line.cost}. Only affects future sales.`}><input className="input" type="number" min="0" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} /></FormField>
        </>)}
        <FormField className="sm:col-span-2" label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Purchase invoice #123" /></FormField>
      </div>
    </Modal>
  );
}
