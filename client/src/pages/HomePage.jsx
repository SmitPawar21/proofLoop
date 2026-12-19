import HealthStatus from '../components/HealthStatus';

function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">ProofLoop</h1>
        <p className="mt-1 mb-4 text-slate-600">Evidence-based task verification.</p>
        <HealthStatus />
      </section>
    </main>
  );
}

export default HomePage;
