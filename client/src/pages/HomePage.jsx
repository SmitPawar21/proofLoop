import { useEffect } from 'react';
import { Navigate } from 'react-router';
import HealthStatus from '../components/HealthStatus';
import { ButtonLink, LoadingState } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getHomePath } from '../utils/auth';

const STEPS = [
  ['Assign', 'Admins create tasks and assign them to contributors, with a priority and a deadline.'],
  ['Prove', 'Contributors submit evidence (an image, a PDF or a link) showing the work is done.'],
  ['Verify', 'Reviewers approve the evidence or reject it with a reason. Approval completes the task.'],
];

function HomePage() {
  const { user, loading } = useAuth();

  useEffect(() => {
    document.title = 'ProofLoop · Evidence-based task verification';
  }, []);

  if (loading) return <LoadingState className="py-24" />;
  // Signed-in users have nothing to do here: go straight to their dashboard.
  if (user) return <Navigate to={getHomePath(user.role)} replace />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-20">
      <section className="max-w-2xl">
        <p className="text-sm font-medium text-brand-700">Evidence-based task verification</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">ProofLoop</h1>
        <p className="mt-4 text-lg text-slate-600">
          Tasks are only complete when there&apos;s proof. Assign work, collect evidence and record every review decision
          in one place.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/register">Create an account</ButtonLink>
          <ButtonLink to="/login" variant="secondary">Log in</ButtonLink>
        </div>
      </section>

      <ol className="mt-16 grid gap-4 sm:grid-cols-3">
        {STEPS.map(([title, text], index) => (
          <li key={title} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold text-brand-700">Step {index + 1}</p>
            <h2 className="mt-1 text-base font-semibold text-slate-900">{title}</h2>
            <p className="mt-2 text-sm text-slate-600">{text}</p>
          </li>
        ))}
      </ol>

      <section aria-label="System status" className="mt-12 border-t border-slate-200 pt-6">
        <HealthStatus />
      </section>
    </div>
  );
}

export default HomePage;
