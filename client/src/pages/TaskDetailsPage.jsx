import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import ActivityLog from '../components/ActivityLog';
import DeleteTaskDialog from '../components/DeleteTaskDialog';
import ReviewDecision from '../components/ReviewDecision';
import SubmissionHistory from '../components/SubmissionHistory';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/TaskBadges';
import {
  Alert, BackLink, Button, ButtonLink, Card, ErrorState, LoadingState, PageContainer, PageHeader, Section,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getSubmissions, getTask, startTask } from '../services/api';
import { getSubmitBlocker } from '../utils/submissions';
import { formatDate, isOverdue } from '../utils/tasks';

// Where "Back to tasks" goes for each role.
const TASK_LIST = { admin: '/admin/tasks', contributor: '/contributor', reviewer: '/reviewer/tasks' };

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
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [starting, setStarting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submissions, setSubmissions] = useState(null);
  const [submissionsError, setSubmissionsError] = useState('');

  const loadTask = useCallback(() => {
    setLoadError('');
    setTask(null);
    getTask(id)
      .then((data) => setTask(data.task))
      .catch((err) => setLoadError(err.message));
  }, [id]);

  // Loaded separately so a history error doesn't hide the task itself.
  const loadSubmissions = useCallback(() => {
    setSubmissionsError('');
    setSubmissions(null);
    getSubmissions(id)
      .then((data) => setSubmissions(data.submissions))
      .catch((err) => setSubmissionsError(err.message));
  }, [id]);

  useEffect(() => {
    loadTask();
    loadSubmissions();
  }, [loadTask, loadSubmissions]);

  async function handleStart() {
    if (starting) return;
    setActionError('');
    setStarting(true);
    try {
      setTask((await startTask(id)).task);
      setNotice("Work started. Submit evidence when you're done.");
    } catch (err) {
      setActionError(err.message);
    } finally {
      setStarting(false);
    }
  }

  const backLink = <BackLink to={TASK_LIST[user.role] || '/'}>Back to tasks</BackLink>;

  if (loadError) {
    const notFound = /not found/i.test(loadError);
    return (
      <PageContainer size="md">
        {backLink}
        <div className="mt-4">
          {notFound ? (
            <Alert title={loadError}>It may have been deleted, or it isn&apos;t assigned to you.</Alert>
          ) : (
            <ErrorState message={loadError} onRetry={loadTask} />
          )}
        </div>
      </PageContainer>
    );
  }
  if (!task) return <LoadingState className="py-24" label="Loading task…" />;

  const isAdmin = user.role === 'admin';
  const isAssignee = user.role === 'contributor' && task.assignedTo?.id === user.id;
  const canStart = isAssignee && task.status === 'Assigned';
  const submitBlocker = submissions && getSubmitBlocker(task, submissions);
  const latest = submissions?.[0];
  const hasRejected = latest?.status === 'Rejected';

  return (
    <PageContainer size="md">
      <PageHeader
        back={backLink}
        title={task.title}
        actions={
          (canStart || isAdmin) && (
            <>
              {canStart && (
                <Button onClick={handleStart} disabled={starting} busy={starting}>
                  Start task
                </Button>
              )}
              {isAdmin && task.status !== 'Completed' && (
                <ButtonLink to={`/admin/tasks/${task.id}/edit`} variant="secondary">Edit</ButtonLink>
              )}
              {isAdmin && (
                <Button variant="danger-outline" onClick={() => setConfirmDelete(true)}>Delete</Button>
              )}
            </>
          )
        }
      />

      {notice && <Alert tone="success" className="mb-4" onDismiss={() => setNotice('')}>{notice}</Alert>}
      {actionError && <Alert className="mb-4">{actionError}</Alert>}

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
          {isOverdue(task) && <OverdueBadge />}
        </div>

        <p className="mt-4 text-sm leading-6 whitespace-pre-wrap text-slate-700">{task.description}</p>

        <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <Detail label="Assigned to">{task.assignedTo ? `${task.assignedTo.name} (${task.assignedTo.email})` : '—'}</Detail>
          <Detail label="Created by">{task.createdBy?.name || '—'}</Detail>
          <Detail label="Deadline">{formatDate(task.deadline)}</Detail>
          <Detail label="Created">{formatDate(task.createdAt)}</Detail>
          <Detail label="Last updated">{formatDate(task.updatedAt)}</Detail>
        </dl>
      </Card>

      <Section id="evidence-heading" title="Evidence" className="mt-6"
        actions={
          isAssignee && submissions && !submitBlocker && (
            <ButtonLink to={`/tasks/${task.id}/submit`} size="sm">
              {hasRejected ? 'Submit corrected version' : 'Submit evidence'}
            </ButtonLink>
          )
        }>
        {isAssignee && submitBlocker && <p className="mb-4 text-sm text-slate-600">{submitBlocker}</p>}
        {/* The latest feedback, so a contributor sees what to fix without opening the version. */}
        {hasRejected && (
          <div className="mb-4">
            <ReviewDecision review={latest.review} />
          </div>
        )}
        {submissionsError ? (
          <ErrorState message={submissionsError} onRetry={loadSubmissions} />
        ) : submissions ? (
          <SubmissionHistory submissions={submissions} omitReasonFor={hasRejected ? latest.id : undefined} />
        ) : (
          <LoadingState className="py-6" label="Loading evidence…" />
        )}
      </Section>

      {/* Re-fetched when the status changes, e.g. after "Start task". */}
      <ActivityLog taskId={task.id} refreshKey={task.status} />

      {confirmDelete && (
        <DeleteTaskDialog
          task={task}
          onCancel={() => setConfirmDelete(false)}
          onDeleted={() => navigate('/admin/tasks', { replace: true, state: { flash: `Deleted "${task.title}".` } })}
        />
      )}
    </PageContainer>
  );
}

export default TaskDetailsPage;
