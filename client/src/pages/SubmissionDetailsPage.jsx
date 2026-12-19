import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { SubmissionStatusBadge } from '../components/TaskBadges';
import { useAuth } from '../context/AuthContext';
import { getSubmission } from '../services/api';
import { EVIDENCE_TYPES, formatBytes } from '../utils/submissions';
import { formatDate } from '../utils/tasks';

const linkClass = 'font-medium text-slate-900 underline break-all';

function Evidence({ submission }) {
  const external = { target: '_blank', rel: 'noopener noreferrer' };

  if (submission.type === 'image') {
    return (
      <a href={submission.url} {...external}>
        <img src={submission.url} alt={`Evidence version ${submission.version}`}
          className="max-h-96 rounded-md border border-slate-200" />
      </a>
    );
  }
  if (submission.type === 'pdf') {
    return (
      <a href={submission.url} {...external} className={linkClass}>
        Open PDF: {submission.file?.originalName} ({formatBytes(submission.file?.size || 0)})
      </a>
    );
  }
  return (
    <a href={submission.url} {...external} className={linkClass}>
      {submission.url}
    </a>
  );
}

function SubmissionDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getSubmission(id)
      .then((data) => setSubmission(data.submission))
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      </main>
    );
  }
  if (!submission) return <p className="p-6 text-center text-slate-500">Loading…</p>;

  const { task } = submission;
  const canResubmit =
    user.role === 'contributor' && submission.status === 'Rejected' && task.assignedTo === user.id;

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link to={`/tasks/${task.id}`} className="text-sm text-slate-600 hover:underline">
        ← {task.title}
      </Link>

      <article className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Submission version {submission.version}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {EVIDENCE_TYPES[submission.type]?.label} by {submission.submittedBy?.name} on {formatDate(submission.createdAt)}
            </p>
          </div>
          <SubmissionStatusBadge status={submission.status} />
        </div>

        <div className="mt-6">
          <Evidence submission={submission} />
        </div>

        <h2 className="mt-6 text-sm font-medium text-slate-700">Description</h2>
        <p className="mt-1 text-sm whitespace-pre-wrap text-slate-700">
          {submission.description || <span className="text-slate-400">No description.</span>}
        </p>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-4 text-sm">
          <Link to={`/tasks/${task.id}`} className="text-slate-700 underline">View all versions</Link>
          {canResubmit && (
            <Link to={`/tasks/${task.id}/submit`} className="rounded-md bg-slate-900 px-3 py-1 text-white hover:bg-slate-700">
              Submit a corrected version
            </Link>
          )}
        </div>
      </article>
    </main>
  );
}

export default SubmissionDetailsPage;
