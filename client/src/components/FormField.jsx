// Label + control + hint + error message. `as` switches the control to a textarea or select.
// The hint and error are linked to the control with aria-describedby.
function FormField({ label, name, error, hint, as: Control = 'input', children, className = '', ...controlProps }) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  const isFile = controlProps.type === 'file';

  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <Control
        id={name}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`block w-full rounded-md border bg-white text-sm text-slate-900 shadow-sm placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 ${
          isFile
            ? 'px-2 py-1.5 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200'
            : 'px-3 py-2'
        } ${error ? 'border-red-400 focus:border-red-500 focus:ring-red-200' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-200'}`}
        {...controlProps}
      >
        {children}
      </Control>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

// After a failed submit, move focus to the first field with an error so
// keyboard and screen-reader users land on what needs fixing.
// `order` lists field names in the order they appear on the form.
export function focusFirstError(errors, order) {
  const name = order.find((field) => errors[field]);
  if (name) document.getElementById(name)?.focus();
}

export default FormField;
