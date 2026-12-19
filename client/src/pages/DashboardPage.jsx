import { useAuth } from '../context/AuthContext';

// Landing page for contributors and reviewers. Their features arrive in later stages.
function DashboardPage({ title, description }) {
  const { user } = useAuth();

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-1 text-slate-600">Welcome, {user.name}.</p>
      <p className="mt-4 text-sm text-slate-500">{description}</p>
    </main>
  );
}

export default DashboardPage;
