import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import ActivityLog from '../components/ActivityLog';
import ReviewDecision from '../components/ReviewDecision';
import SubmissionHistory from '../components/SubmissionHistory';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/TaskBadges';
import { useAuth } from '../context/AuthContext';
import { deleteTask, getSubmissions, getTask, startTask } from '../services/api';
import { getHomePath } from '../utils/auth';
import { getSubmitBlocker } from '../utils/submissions';
import { formatDate, isOverdue } from '../utils/tasks';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-slate-900">{children}</dd>
    </div>
  );
}

function TaskDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submissions, setSubmissions] = useState(null);
  const [submissionsError, setSubmissionsError] = useState('');

  useEffect(() => {
    getTask(id)
      .then((data) => setTask(data.task))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
    // Loaded separately so a history error doesn't hide the task itself.
    getSubmissions(id)
      .then((data) => setSubmissions(data.submissions))
      .catch((err) => setSubmissionsError(err.message));
  }, [id]);

  async function handleStart() {
    setError('');
    try {
      setTask((await startTask(id)).task);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    try {
      await deleteTask(id);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  const backLink = (
    <Link to={getHomePath(user.role)} className="text-sm text-slate-600 hover:underline">
      ← Back to tasks
    </Link>
  );

  if (loading) return <p className="p-6 text-center text-slate-500">Loading…</p>;

  if (!task) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        {backLink}
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      </main>
    );
  }

  const isAdmin = user.role === 'admin';
  const isAssignee = user.role === 'contributor' && task.assignedTo?.id === user.id;
  const canStart = isAssignee && task.status === 'Assigned';
  const submitBlocker = submissions && getSubmitBlocker(task, submissions);
  const hasRejected = submissions?.[0]?.status === 'Rejected';

  return (
    <main className="mx-auto max-w-3xl p-6">
      {backLink}

      <article className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{task.title}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isOverdue(task) && <OverdueBadge />}
            </div>
          </div>

          <div className="flex gap-2">
            {canStart && (
              <button type="button" onClick={handleStart}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
                Start task
              </button>
            )}
            {isAdmin && (
              <>
                {task.status !== 'Completed' && (
                <Link to={`/admin/tasks/${task.id}/edit`} className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">
                  Edit
                </Link>
                )}
                <button type="button" onClick={handleDelete}
                  className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50">
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <p className="mt-6 text-sm whitespace-pre-wrap text-slate-700">{task.description}</p>

        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <Detail label="Assigned to">{task.assignedTo ? `${task.assignedTo.name} (${task.assignedTo.email})` : '—'}</Detail>
          <Detail label="Created by">{task.createdBy?.name || '—'}</Detail>
          <Detail label="Deadline">{formatDate(task.deadline)}</Detail>
          <Detail label="Created">{formatDate(task.createdAt)}</Detail>
          <Detail label="Last updated">{formatDate(task.updatedAt)}</Detail>
        </dl>
      </article>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6" aria-labelledby="evidence-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="evidence-heading" className="text-lg font-semibold text-slate-900">Evidence</h2>
          {isAssignee && submissions && !submitBlocker && (
            <Link to={`/tasks/${task.id}/submit`}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
              {hasRejected ? 'Submit corrected version' : 'Submit evidence'}
            </Link>
          )}
        </div>
        {isAssignee && submitBlocker && <p className="mb-3 text-sm text-slate-600">{submitBlocker}</p>}
        {hasRejected && (
          <div className="mb-4">
            <ReviewDecision review={submissions[0].review} />
          </div>
        )}
        {submissionsError ? (
          <p className="text-sm text-red-700">{submissionsError}</p>
        ) : submissions ? (
          <SubmissionHistory submissions={submissions} />
        ) : (
          <p className="text-sm text-slate-500">Loading evidence…</p>
        )}
      </section>

      {/* Re-fetched when the status changes, e.g. after "Start task". */}
      <ActivityLog taskId={task.id} refreshKey={task.status} />
    </main>
  );
}

export default TaskDetailsPage;
