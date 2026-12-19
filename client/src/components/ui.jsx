import { useEffect } from 'react';
import { Link } from 'react-router';

// Small shared building blocks so every page uses the same buttons, messages and states.

const BUTTON_VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shadow-sm',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  'danger-outline': 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  success: 'bg-green-700 text-white hover:bg-green-800 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
};

const BUTTON_SIZES = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
};

export function buttonClass(variant = 'primary', size = 'md', extra = '') {
  return [
    'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    extra,
  ].join(' ');
}

export function Button({ variant, size, className = '', type = 'button', busy = false, children, ...props }) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} aria-busy={busy || undefined} {...props}>
      {busy && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className = '', ...props }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={`animate-spin motion-reduce:animate-none ${className}`}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// A whole section, or the whole page, waiting for data.
export function LoadingState({ label = 'Loading…', className = '' }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-3 py-12 text-sm text-slate-500 ${className}`}>
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

// "Nothing here yet", with an optional next step.
export function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const ALERT_TONES = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-green-200 bg-green-50 text-green-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-slate-200 bg-slate-50 text-slate-700',
};

// Errors are announced immediately (role="alert"); other tones politely (role="status").
export function Alert({ tone = 'error', title, children, action, onDismiss, className = '' }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-md border px-4 py-3 text-sm ${ALERT_TONES[tone]} ${className}`}>
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-m-1 rounded p-1 opacity-70 hover:opacity-100">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>
      )}
    </div>
  );
}

// A failed load, with a retry button when the page can reload.
export function ErrorState({ message, onRetry, className = '' }) {
  return (
    <Alert tone="error" title="Something went wrong" className={className}
      action={onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}>
      {message}
    </Alert>
  );
}

// Page title, optional description and actions. Also sets the browser tab title.
export function PageHeader({ title, description, actions, back }) {
  useEffect(() => {
    document.title = `${title} · ProofLoop`;
  }, [title]);

  return (
    <div className="mb-6">
      {back}
      <div className={`flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${back ? 'mt-3' : ''}`}>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function BackLink({ to, children }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}

export function Card({ as: Tag = 'section', className = '', children, ...props }) {
  return (
    <Tag className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`} {...props}>
      {children}
    </Tag>
  );
}

// Card with a heading row; `id` links the heading for aria-labelledby.
export function Section({ id, title, actions, children, className = '' }) {
  return (
    <Card aria-labelledby={id} className={`p-5 sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="text-base font-semibold text-slate-900">{title}</h2>
        {actions}
      </div>
      {children}
    </Card>
  );
}

export function PageContainer({ size = 'lg', children }) {
  const width = { sm: 'max-w-2xl', md: 'max-w-3xl', lg: 'max-w-6xl' }[size];
  return <div className={`mx-auto w-full ${width} px-4 py-6 sm:px-6 sm:py-8`}>{children}</div>;
}
