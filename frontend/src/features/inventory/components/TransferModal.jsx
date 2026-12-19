import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/common/Modal.jsx';
import { FormField } from '../../../components/common/FormField.jsx';
import { transferStock } from '../services/inventoryService.js';
import { errorMessage } from '../../../lib/api.js';

/** The only way stock moves between the shop and a godown bucket. */
export default function TransferModal({ line, lookups, onClose, onDone }) {
  const [direction, setDirection] = useState('shop_to_godown');
  const [godownId, setGodownId] = useState(line.godown_id || lookups.godowns[0]?.id || '');
  const [qty, setQty] = useState('');
  const [loc, setLoc] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const from = direction === 'shop_to_godown' ? line.shop_qty : line.godown_qty;

  const submit = async () => {
    const n = Number(qty);
    if (!Number.isInteger(n) || n <= 0) return toast.error('Enter a whole quantity greater than zero');
    if (n > from) return toast.error(`Only ${from} available to move`);
    setBusy(true);
    try {
      await transferStock({ partner_inventory_id: line.inventory_id, direction, godown_id: godownId || undefined, quantity: n, godown_location: loc || undefined, note: note || undefined });
      toast.success('Stock transferred'); onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Transfer stock" subtitle={`${line.item_code} · ${line.brand || '—'} · ${line.partner_name} — Shop ${line.shop_qty}, Godown ${line.godown_qty}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Moving…' : 'Transfer'}</button></>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <FormField label="Direction"><select className="input" value={direction} onChange={(e) => setDirection(e.target.value)}><option value="shop_to_godown">Shop → Godown</option><option value="godown_to_shop">Godown → Shop</option></select></FormField>
        <FormField label="Godown"><select className="input" value={godownId} onChange={(e) => setGodownId(e.target.value)}>{lookups.godowns.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></FormField>
        <FormField label="Quantity" required hint={`${from} available at the source`}><input className="input" type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></FormField>
        <FormField label="Godown location (optional)"><input className="input" value={loc} onChange={(e) => setLoc(e.target.value)} placeholder={line.godown_location || 'e.g. A3'} /></FormField>
        <FormField className="sm:col-span-2" label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></FormField>
      </div>
    </Modal>
  );
}
