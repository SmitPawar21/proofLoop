import { Link } from 'react-router';
import { formatDate } from '../utils/tasks';
import { EVIDENCE_TYPES } from '../utils/submissions';
import ReviewDecision from './ReviewDecision';
import { SubmissionStatusBadge } from './TaskBadges';

// Every version submitted for a task, newest first.
function SubmissionHistory({ submissions }) {
  if (submissions.length === 0) {
    return <p className="text-sm text-slate-500">No evidence submitted yet.</p>;
  }

  return (
    <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200" aria-label="Submission history">
      {submissions.map((submission) => (
        <li key={submission.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <div>
            <Link to={`/submissions/${submission.id}`} className="font-medium text-slate-900 hover:underline">
              Version {submission.version}
            </Link>
            <span className="ml-2 text-slate-500">
              {EVIDENCE_TYPES[submission.type]?.label} · {formatDate(submission.createdAt)}
            </span>
            <ReviewDecision review={submission.review} compact />
          </div>
          <SubmissionStatusBadge status={submission.status} />
        </li>
      ))}
    </ol>
  );
}

export default SubmissionHistory;
