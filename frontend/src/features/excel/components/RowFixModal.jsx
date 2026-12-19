import { useState } from 'react';
import Modal from '../../../components/common/Modal.jsx';
import { FormField } from '../../../components/common/FormField.jsx';

/** Correct a row's values before importing. Everything is re-validated on the server. */
export default function RowFixModal({ row, fields, partners, onClose, onSave }) {
  const [d, setD] = useState({ ...row.data });
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} size="lg" title={`Fix row ${row.rowNumber}`} subtitle="Original Excel values are kept in the import record; this only changes what is imported."
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={() => onSave(d)}>Apply & re-check</button></>}>
      {row.errors.length > 0 && <ul className="mb-4 rounded-lg bg-danger-soft text-danger px-4 py-2.5 list-disc pl-8">{row.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="grid sm:grid-cols-2 gap-4">
        {fields.map((f) => (
          <FormField key={f.key} label={f.label} required={f.required}>
            {f.key === 'partner' ? (
              <select className="input" value={d.partner ?? ''} onChange={set('partner')}><option value="">Select…</option>{partners.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}</select>
            ) : <input className="input" value={d[f.key] ?? ''} onChange={set(f.key)} />}
          </FormField>))}
      </div>
    </Modal>
  );
}
