import { Link } from 'react-router';
import { formatDate } from '../utils/tasks';
import { EVIDENCE_TYPES } from '../utils/submissions';
import ReviewDecision from './ReviewDecision';
import { SubmissionStatusBadge } from './TaskBadges';
import { EmptyState } from './ui';

// Every version submitted for a task, newest first. `omitReasonFor` skips the
// short reason for one version whose full decision is already shown above.
function SubmissionHistory({ submissions, omitReasonFor }) {
  if (submissions.length === 0) {
    return <EmptyState title="No evidence submitted yet." />;
  }

  return (
    <ol className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200" aria-label="Submission history">
      {submissions.map((submission) => (
        <li key={submission.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-slate-50">
          <div className="min-w-0">
            <Link to={`/submissions/${submission.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
              Version {submission.version}
            </Link>
            <span className="ml-2 text-slate-500">
              {EVIDENCE_TYPES[submission.type]?.label} · {formatDate(submission.createdAt)}
            </span>
            {submission.id !== omitReasonFor && <ReviewDecision review={submission.review} compact />}
          </div>
          <SubmissionStatusBadge status={submission.status} />
        </li>
      ))}
    </ol>
  );
}

export default SubmissionHistory;
