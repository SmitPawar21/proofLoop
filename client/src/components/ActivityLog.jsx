import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { getTaskActivity } from '../services/api';
import { formatDate } from '../utils/tasks';
import { EmptyState, ErrorState, LoadingState, Section } from './ui';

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

// Colour-coded dot per kind of event; the sentence itself carries the meaning.
function dotClass(action) {
  if (action === 'submission.approved') return 'bg-green-600';
  if (action === 'submission.rejected' || action === 'task.deleted') return 'bg-red-500';
  if (action.startsWith('submission.')) return 'bg-amber-500';
  return 'bg-slate-400';
}

// A timeline of audit records. With `showTask`, each entry also names its task
// (used by the admin overview, where records come from many tasks).
export function ActivityList({ activity, showTask = false, label = 'Activity' }) {
  return (
    <ol aria-label={label} className="space-y-4">
      {activity.map((entry) => (
        <li key={entry.id} className="relative flex gap-3 text-sm">
          <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotClass(entry.action)}`} />
          <div className="min-w-0">
            <p className="text-slate-800">
              <span className="font-medium text-slate-900">{entry.actor?.name || 'Deleted user'}</span> {describeActivity(entry)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {showTask && (
                <>
                  {entry.task?.id ? (
                    <Link to={`/tasks/${entry.task.id}`} className="font-medium text-slate-600 hover:text-brand-700 hover:underline">
                      {entry.task.title}
                    </Link>
                  ) : (
                    <span>{entry.details?.title || 'Deleted task'} (deleted)</span>
                  )}
                  {' · '}
                </>
              )}
              <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// The task's audit trail, newest first. Read-only: records are written by the server.
function ActivityLog({ taskId, refreshKey }) {
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    let active = true;
    setError('');
    getTaskActivity(taskId)
      .then((data) => active && setActivity(data.activity))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, [taskId]);

  useEffect(load, [load, refreshKey]);

  return (
    <Section id="activity-heading" title="Activity" className="mt-6">
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !activity ? (
        <LoadingState className="py-6" label="Loading activity…" />
      ) : activity.length === 0 ? (
        <EmptyState title="No activity recorded yet." />
      ) : (
        <ActivityList activity={activity} />
      )}
    </Section>
  );
}

export default ActivityLog;
