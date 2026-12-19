import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import DashboardStats from '../components/DashboardStats';
import { SubmissionStatusBadge } from '../components/TaskBadges';
import { Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from '../components/ui';
import { getReviewHistory, getReviewQueue } from '../services/api';
import { EVIDENCE_TYPES } from '../utils/submissions';
import { formatDate } from '../utils/tasks';

const TABS = [
  { id: 'pending', label: 'Awaiting review' },
  { id: 'history', label: 'Review history' },
];

function SubmissionRow({ submission, children }) {
  return (
    <li className="relative flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm hover:bg-slate-50 sm:px-5">
      <div className="min-w-0">
        {/* The link covers the whole row, so any part of it opens the submission. */}
        <Link to={`/submissions/${submission.id}`}
          className="font-medium text-slate-900 after:absolute after:inset-0 hover:text-brand-700 hover:underline">
          {submission.task?.title || 'Deleted task'}
        </Link>
        <p className="mt-0.5 text-slate-500">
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
  const tabRefs = useRef({});

  const [submissions, setSubmissions] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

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
  }, [tab, decision, reloadKey]);

  const selectTab = (id) => setSearchParams(id === 'history' ? { tab: 'history' } : {});

  // Left and right arrows move between tabs, as in any tab list.
  function handleTabKey(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = TABS[(TABS.findIndex((item) => item.id === tab) + 1) % TABS.length].id;
    selectTab(next);
    tabRefs.current[next]?.focus();
  }

  const isHistory = tab === 'history';

  return (
    <PageContainer>
      <PageHeader title="Review queue" description="Check submitted evidence and approve or reject it." />

      <DashboardStats />

      <div role="tablist" aria-label="Review lists" className="flex gap-1 border-b border-slate-200">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="review-panel"
            tabIndex={tab === id ? 0 : -1} ref={(node) => (tabRefs.current[id] = node)}
            onClick={() => selectTab(id)} onKeyDown={handleTabKey}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}>
            {label}
          </button>
        ))}
      </div>

      <div id="review-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="pt-4">
        {isHistory && (
          <select aria-label="Filter by decision" value={decision} onChange={(event) => setDecision(event.target.value)}
            className="mb-4 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none">
            <option value="">All decisions</option>
            <option>Approved</option>
            <option>Rejected</option>
          </select>
        )}

        {error ? (
          <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
        ) : !submissions ? (
          <LoadingState label={isHistory ? 'Loading review history…' : 'Loading the queue…'} />
        ) : submissions.length === 0 ? (
          isHistory ? (
            <EmptyState title="No review decisions yet." description="Submissions you approve or reject will be listed here." />
          ) : (
            <EmptyState title="Nothing is waiting for review." description="New submissions will appear here. You'll also see a notification count in the header." />
          )
        ) : (
          <Card as="div" className="overflow-hidden">
            {!isHistory && (
              <p className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500 sm:px-5">
                {submissions.length} waiting · oldest first
              </p>
            )}
            <ul aria-label={isHistory ? 'Review history' : 'Awaiting review'} className="divide-y divide-slate-200">
              {submissions.map((submission) => (
                <SubmissionRow key={submission.id} submission={submission}>
                  {isHistory ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {submission.review?.decision} by {submission.review?.reviewer?.name} on {formatDate(submission.review?.reviewedAt)}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-500">Submitted {formatDate(submission.createdAt)}</p>
                  )}
                </SubmissionRow>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}

export default ReviewDashboardPage;
