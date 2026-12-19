import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/TaskBadges';
import { useAuth } from '../context/AuthContext';
import { deleteTask, getTask, startTask } from '../services/api';
import { getHomePath } from '../utils/auth';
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

  useEffect(() => {
    getTask(id)
      .then((data) => setTask(data.task))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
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
  const canStart = user.role === 'contributor' && task.status === 'Assigned';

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
                <Link to={`/admin/tasks/${task.id}/edit`} className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">
                  Edit
                </Link>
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
    </main>
  );
}

export default TaskDetailsPage;
