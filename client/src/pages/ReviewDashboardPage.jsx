import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import DashboardStats from '../components/DashboardStats';
import { SubmissionStatusBadge } from '../components/TaskBadges';
import { getReviewHistory, getReviewQueue } from '../services/api';
import { EVIDENCE_TYPES } from '../utils/submissions';
import { formatDate } from '../utils/tasks';

const TABS = [
  { id: 'pending', label: 'Awaiting review' },
  { id: 'history', label: 'Review history' },
];

function SubmissionRow({ submission, children }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <div className="min-w-0">
        <Link to={`/submissions/${submission.id}`} className="font-medium text-slate-900 hover:underline">
          {submission.task?.title || 'Deleted task'}
        </Link>
        <p className="text-slate-500">
          Version {submission.version} · {EVIDENCE_TYPES[submission.type]?.label} · by {submission.submittedBy?.name}
        </p>
        {children}
      </div>
      <SubmissionStatusBadge status={submission.status} />
    </li>
  );
}

function ReviewDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'history' ? 'history' : 'pending';
  const [decision, setDecision] = useState('');

  const [submissions, setSubmissions] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setSubmissions(null);
    setError('');
    const load = tab === 'history' ? getReviewHistory(decision) : getReviewQueue();
    load
      .then((data) => active && setSubmissions(data.submissions))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [tab, decision]);

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="text-2xl font-semibold text-slate-900">Reviews</h1>
      <p className="mt-1 text-slate-600">Check submitted evidence and approve or reject it.</p>

      <div className="mt-6">
        <DashboardStats />
      </div>

      <div role="tablist" aria-label="Review lists" className="mt-6 flex gap-1 border-b border-slate-200">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            onClick={() => setSearchParams(id === 'history' ? { tab: 'history' } : {})}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === id ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'history' && (
        <select aria-label="Filter by decision" value={decision} onChange={(event) => setDecision(event.target.value)}
          className="mt-4 rounded-md border border-slate-300 bg-white px-2 py-2 text-sm">
          <option value="">All decisions</option>
          <option>Approved</option>
          <option>Rejected</option>
        </select>
      )}

      <div className="mt-4">
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {!error && !submissions && <p className="text-sm text-slate-500">Loading…</p>}
        {submissions?.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            {tab === 'history' ? 'No review decisions yet.' : 'Nothing is waiting for review.'}
          </p>
        )}
        {submissions?.length > 0 && (
          <ul aria-label={tab === 'history' ? 'Review history' : 'Awaiting review'}
            className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {submissions.map((submission) => (
              <SubmissionRow key={submission.id} submission={submission}>
                {tab === 'history' ? (
                  <p className="text-xs text-slate-500">
                    {submission.review?.decision} by {submission.review?.reviewer?.name} on {formatDate(submission.review?.reviewedAt)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">Submitted {formatDate(submission.createdAt)}</p>
                )}
              </SubmissionRow>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export default ReviewDashboardPage;
