import { useEffect } from 'react';
import { Alert } from './ui';

// Shared layout for the login and register forms.
function AuthCard({ title, subtitle, error, children, footer }) {
  useEffect(() => {
    document.title = `${title} · ProofLoop`;
  }, [title]);

  return (
    <div className="flex justify-center px-4 py-12 sm:py-20">
      <section className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          {error && <Alert className="mb-4">{error}</Alert>}
          {children}
        </div>
        <p className="mt-6 text-center text-sm text-slate-600">{footer}</p>
      </section>
    </div>
  );
}

export default AuthCard;
