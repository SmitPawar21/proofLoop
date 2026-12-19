import { Link } from 'react-router';
import HealthStatus from '../components/HealthStatus';
import { useAuth } from '../context/AuthContext';
import { getHomePath } from '../utils/auth';

function HomePage() {
  const { user } = useAuth();

  return (
    <main className="flex justify-center p-6 pt-16">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">ProofLoop</h1>
        <p className="mt-1 mb-4 text-slate-600">Evidence-based task verification.</p>
        <HealthStatus />
        <Link
          to={user ? getHomePath(user.role) : '/login'}
          className="mt-6 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          {user ? 'Go to dashboard' : 'Log in'}
        </Link>
      </section>
    </main>
  );
}

export default HomePage;
