import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import Dialog from '../components/Dialog';
import EvidencePreview from '../components/EvidencePreview';
import FormField from '../components/FormField';
import ReviewDecision from '../components/ReviewDecision';
import SubmissionHistory from '../components/SubmissionHistory';
import { SubmissionStatusBadge } from '../components/TaskBadges';
import {
  Alert, BackLink, Button, ButtonLink, Card, ErrorState, LoadingState, PageContainer, PageHeader, Section,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { approveSubmission, getSubmission, getSubmissions, rejectSubmission } from '../services/api';
import { EVIDENCE_TYPES } from '../utils/submissions';
import { formatDate } from '../utils/tasks';

const MIN_REASON = 10;

// Approve and reject dialogs. `onDone` receives the updated submission.
function ReviewDialog({ kind, submission, onClose, onDone }) {
  const rejecting = kind === 'reject';
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A ref, not state: a second click in the same tick must see it immediately.
  const inFlight = useRef(false);

  async function handleConfirm(event) {
    event.preventDefault();
    if (inFlight.current) return; // ignore double clicks
    setError('');

    const trimmed = reason.trim();
    if (rejecting && trimmed.length < MIN_REASON) {
      setError(trimmed ? `Explain the rejection in at least ${MIN_REASON} characters` : 'A reason is required to reject a submission');
      document.getElementById('reason')?.focus();
      return;
    }

    inFlight.current = true;
    setBusy(true);
    try {
      const action = rejecting ? rejectSubmission : approveSubmission;
      const { submission: updated } = await action(submission.id, trimmed);
      onDone(updated);
    } catch (err) {
      setError(err.errors?.reason || err.message);
      inFlight.current = false;
      setBusy(false);
      if (err.status === 409) onDone(null); // someone else decided first: reload
    }
  }

  return (
    <Dialog
      title={rejecting ? 'Reject submission' : 'Approve submission'}
      description={
        rejecting
          ? 'The contributor will see your reason and can submit a corrected version.'
          : `Approving version ${submission.version} marks the task as completed. This cannot be undone.`
      }
      onClose={busy ? () => {} : onClose}
    >
      <form onSubmit={handleConfirm} noValidate className="space-y-4">
        <FormField
          label={rejecting ? 'Reason for rejection' : 'Comment (optional)'}
          name="reason" as="textarea" rows={4} value={reason} disabled={busy}
          hint={rejecting ? `At least ${MIN_REASON} characters. Say what's missing or wrong.` : undefined}
          error={error && rejecting ? error : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
        {error && !rejecting && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant={rejecting ? 'danger' : 'success'} disabled={busy} busy={busy}>
            {busy ? 'Saving…' : rejecting ? 'Reject' : 'Approve'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Meta({ label, children }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-900">{children}</dd>
    </div>
  );
}

function SubmissionDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [submission, setSubmission] = useState(null);
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject' | null
  const [notice, setNotice] = useState(null); // { tone, text }

  // Reloads keep what's on screen until the new data arrives.
  const load = useCallback(() => {
    setError('');
    getSubmission(id)
      .then(({ submission: loaded }) => {
        setSubmission(loaded);
        return getSubmissions(loaded.task.id);
      })
      .then((data) => setVersions(data.submissions))
      .catch((err) => setError(err.message));
  }, [id]);

  useEffect(load, [load]);

  function handleReviewed(updated) {
    setDialog(null);
    if (updated) {
      setSubmission({ ...updated, task: submission.task });
      setNotice({ tone: 'success', text: `Submission ${updated.status.toLowerCase()}.` });
    } else {
      setNotice({ tone: 'warning', text: 'This submission was already reviewed. Showing the latest state.' });
    }
    load();
  }

  const isReviewer = user.role === 'reviewer';

  if (error && !submission) {
    return (
      <PageContainer size="md">
        <BackLink to={isReviewer ? '/reviewer' : '/'}>{isReviewer ? 'Back to review queue' : 'Back'}</BackLink>
        <div className="mt-4">
          {/not found/i.test(error) ? <Alert title={error} /> : <ErrorState message={error} onRetry={load} />}
        </div>
      </PageContainer>
    );
  }
  if (!submission) return <LoadingState className="py-24" label="Loading submission…" />;

  const { task } = submission;
  const pending = submission.status === 'Pending Review';
  const canReview = isReviewer && pending;
  const canResubmit = user.role === 'contributor' && submission.status === 'Rejected' && task.assignedTo === user.id;
  const otherVersions = versions?.filter((version) => version.id !== submission.id) || [];

  return (
    <PageContainer>
      <PageHeader
        back={
          <BackLink to={isReviewer ? '/reviewer' : `/tasks/${task.id}`}>
            {isReviewer ? 'Back to review queue' : task.title}
          </BackLink>
        }
        title={`Submission version ${submission.version}`}
        description={
          <>
            For <Link to={`/tasks/${task.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">{task.title}</Link>
          </>
        }
        actions={<SubmissionStatusBadge status={submission.status} />}
      />

      {notice && (
        <Alert tone={notice.tone} className="mb-4" onDismiss={() => setNotice(null)}
          action={isReviewer && !pending && <Link to="/reviewer" className="font-medium underline">Back to the review queue</Link>}>
          {notice.text}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section id="evidence-heading" title="Evidence">
            <EvidencePreview submission={submission} />
            <h3 className="mt-6 text-sm font-medium text-slate-700">Contributor&apos;s description</h3>
            <p className="mt-1 text-sm leading-6 whitespace-pre-wrap text-slate-700">
              {submission.description || <span className="text-slate-400">No description.</span>}
            </p>
          </Section>
        </div>

        <aside className="space-y-6" aria-label="Review">
          <Card className="p-5">
            <dl className="divide-y divide-slate-100">
              <Meta label="Type">{EVIDENCE_TYPES[submission.type]?.label}</Meta>
              <Meta label="Submitted by">{submission.submittedBy?.name}</Meta>
              <Meta label="Submitted">{formatDate(submission.createdAt)}</Meta>
            </dl>

            <div className="mt-4">
              {submission.review?.decision ? (
                <ReviewDecision review={submission.review} />
              ) : (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Awaiting review.</p>
              )}
            </div>

            {(canReview || canResubmit) && (
              <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row lg:flex-col">
                {canReview && (
                  <>
                    <Button variant="success" onClick={() => setDialog('approve')} className="flex-1">Approve</Button>
                    <Button variant="danger-outline" onClick={() => setDialog('reject')} className="flex-1">Reject</Button>
                  </>
                )}
                {canResubmit && (
                  <ButtonLink to={`/tasks/${task.id}/submit`} className="flex-1">Submit a corrected version</ButtonLink>
                )}
              </div>
            )}
          </Card>

          <Section id="versions-heading" title="Other versions">
            {versions ? (
              otherVersions.length > 0 ? (
                <SubmissionHistory submissions={otherVersions} />
              ) : (
                <p className="text-sm text-slate-500">This is the only version.</p>
              )
            ) : (
              <LoadingState className="py-4" label="Loading versions…" />
            )}
          </Section>
        </aside>
      </div>

      {dialog && (
        <ReviewDialog kind={dialog} submission={submission} onClose={() => setDialog(null)} onDone={handleReviewed} />
      )}
    </PageContainer>
  );
}

export default SubmissionDetailsPage;
