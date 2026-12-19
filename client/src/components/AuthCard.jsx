// Shared layout for the login and register forms.
function AuthCard({ title, error, children, footer }) {
  return (
    <main className="flex justify-center p-6">
      <section className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-4 text-xl font-semibold text-slate-900">{title}</h1>
        {error && (
          <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {children}
        <p className="mt-4 text-sm text-slate-600">{footer}</p>
      </section>
    </main>
  );
}

export default AuthCard;
