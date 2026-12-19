import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ConfigField } from './FormField.jsx';

/** Form built from a field list + zod schema. */
export default function EntityForm({ fields, schema, defaultValues, onSubmit, submitLabel = 'Save', onCancel, busy }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {fields.map((f) => <ConfigField key={f.name} field={f} register={register} errors={errors} />)}
      </div>
      <div className="flex justify-end gap-2 mt-5">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}
