import { useEffect, useState } from 'react';
import { getTaskActivity } from '../services/api';
import { formatDate } from '../utils/tasks';

function describeChanges(changes = {}) {
  return Object.entries(changes)
    .map(([field, change]) => {
      if (field === 'description') return 'description';
      const show = (value) => (field === 'deadline' ? formatDate(value) : `"${value}"`);
      return `${field} from ${show(change.from)} to ${show(change.to)}`;
    })
    .join(', ');
}

// Turns an audit record into one readable sentence.
export function describeActivity({ action, details = {} }) {
  switch (action) {
    case 'task.created':
      return 'created the task';
    case 'task.assigned':
      return details.from
        ? `reassigned it from ${details.from.name} to ${details.to?.name}`
        : `assigned it to ${details.to?.name}`;
    case 'task.updated':
      return `changed ${describeChanges(details.changes)}`;
    case 'task.started':
      return 'started work';
    case 'task.deleted':
      return 'deleted the task';
    case 'submission.submitted':
      return `submitted evidence (version ${details.version})`;
    case 'submission.resubmitted':
      return `submitted a corrected version (version ${details.version})`;
    case 'submission.approved':
      return `approved version ${details.version}`;
    case 'submission.rejected':
      return `rejected version ${details.version}: ${details.reason}`;
    default:
      return action;
  }
}

// The task's audit trail, newest first. Read-only: records are written by the server.
function ActivityLog({ taskId, refreshKey }) {
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getTaskActivity(taskId)
      .then((data) => active && (setActivity(data.activity), setError('')))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [taskId, refreshKey]);

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-6" aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="mb-4 text-lg font-semibold text-slate-900">Activity</h2>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : !activity ? (
        <p className="text-sm text-slate-500">Loading activity…</p>
      ) : activity.length === 0 ? (
        <p className="text-sm text-slate-500">No activity recorded yet.</p>
      ) : (
        <ol aria-label="Activity" className="space-y-3 border-l border-slate-200 pl-4">
          {activity.map((entry) => (
            <li key={entry.id} className="text-sm">
              <p className="text-slate-800">
                <span className="font-medium">{entry.actor?.name || 'Deleted user'}</span> {describeActivity(entry)}
              </p>
              <p className="text-xs text-slate-500">
                <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default ActivityLog;
