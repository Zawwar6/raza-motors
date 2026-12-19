export function FormField({ label, error, hint, children, className = '', required }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}{required && <span className="text-danger"> *</span>}</label>}
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/** Generic form field driven by a config object, for use with react-hook-form's `register`. */
export function ConfigField({ field, register, errors }) {
  const err = errors?.[field.name]?.message;
  const common = { ...register(field.name), id: field.name, placeholder: field.placeholder, disabled: field.disabled };
  let control;
  if (field.type === 'select') {
    control = (
      <select className="input" {...common}>
        {field.placeholderOption !== false && <option value="">{field.placeholderOption || 'Select…'}</option>}
        {(field.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else if (field.type === 'textarea') control = <textarea rows={field.rows || 3} className="input" {...common} />;
  else control = <input className="input" type={field.type || 'text'} step={field.type === 'number' ? field.step || 'any' : undefined} {...common} />;
  return <FormField label={field.label} error={err} hint={field.hint} required={field.required} className={field.span === 2 ? 'sm:col-span-2' : ''}>{control}</FormField>;
}
