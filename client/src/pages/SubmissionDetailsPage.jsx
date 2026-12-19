import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import Dialog from '../components/Dialog';
import EvidencePreview from '../components/EvidencePreview';
import FormField from '../components/FormField';
import ReviewDecision from '../components/ReviewDecision';
import SubmissionHistory from '../components/SubmissionHistory';
import { SubmissionStatusBadge } from '../components/TaskBadges';
import { useAuth } from '../context/AuthContext';
import { approveSubmission, getSubmission, getSubmissions, rejectSubmission } from '../services/api';
import { EVIDENCE_TYPES } from '../utils/submissions';
import { formatDate } from '../utils/tasks';

const MIN_REASON = 10;
const buttonBase = 'rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60';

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
    <Dialog title={rejecting ? 'Reject submission' : 'Approve submission'} onClose={busy ? () => {} : onClose}>
      <form onSubmit={handleConfirm} noValidate className="space-y-4">
        <p className="text-sm text-slate-600">
          {rejecting
            ? 'The contributor will see your reason and can submit a corrected version.'
            : `Approving version ${submission.version} marks the task as completed. This cannot be undone.`}
        </p>
        <FormField
          label={rejecting ? 'Reason for rejection' : 'Comment (optional)'}
          name="reason" as="textarea" rows={4} value={reason} disabled={busy}
          error={error && rejecting ? error : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
        {error && !rejecting && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={`${buttonBase} border border-slate-300 text-slate-700`}>
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className={`${buttonBase} text-white ${rejecting ? 'bg-red-600 hover:bg-red-700' : 'bg-green-700 hover:bg-green-800'}`}>
            {busy ? 'Saving…' : rejecting ? 'Reject' : 'Approve'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function SubmissionDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [submission, setSubmission] = useState(null);
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject' | null
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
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
      setNotice(`Submission ${updated.status.toLowerCase()}.`);
    } else {
      setNotice('This submission was already reviewed. Showing the latest state.');
    }
    load();
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      </main>
    );
  }
  if (!submission) return <p className="p-6 text-center text-slate-500">Loading…</p>;

  const { task } = submission;
  const pending = submission.status === 'Pending Review';
  const canReview = user.role === 'reviewer' && pending;
  const canResubmit = user.role === 'contributor' && submission.status === 'Rejected' && task.assignedTo === user.id;
  const otherVersions = versions?.filter((version) => version.id !== submission.id) || [];

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link to={user.role === 'reviewer' ? '/reviewer' : `/tasks/${task.id}`} className="text-sm text-slate-600 hover:underline">
        ← {user.role === 'reviewer' ? 'Back to reviews' : task.title}
      </Link>

      {notice && <p role="status" className="mt-4 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">{notice}</p>}

      <article className="mt-4 rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">
              <Link to={`/tasks/${task.id}`} className="hover:underline">{task.title}</Link>
            </p>
            <h1 className="text-2xl font-semibold text-slate-900">Submission version {submission.version}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {EVIDENCE_TYPES[submission.type]?.label} by {submission.submittedBy?.name} on {formatDate(submission.createdAt)}
            </p>
          </div>
          <SubmissionStatusBadge status={submission.status} />
        </div>

        <div className="mt-6">
          <EvidencePreview submission={submission} />
        </div>

        <h2 className="mt-6 text-sm font-medium text-slate-700">Contributor&apos;s description</h2>
        <p className="mt-1 text-sm whitespace-pre-wrap text-slate-700">
          {submission.description || <span className="text-slate-400">No description.</span>}
        </p>

        <div className="mt-6">
          {submission.review?.decision ? (
            <ReviewDecision review={submission.review} />
          ) : (
            <p className="text-sm text-slate-500">Awaiting review.</p>
          )}
        </div>

        {(canReview || canResubmit) && (
          <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-4">
            {canReview && (
              <>
                <button type="button" onClick={() => setDialog('approve')} className={`${buttonBase} bg-green-700 text-white hover:bg-green-800`}>
                  Approve
                </button>
                <button type="button" onClick={() => setDialog('reject')} className={`${buttonBase} border border-red-300 text-red-700 hover:bg-red-50`}>
                  Reject
                </button>
              </>
            )}
            {canResubmit && (
              <Link to={`/tasks/${task.id}/submit`} className={`${buttonBase} bg-slate-900 text-white hover:bg-slate-700`}>
                Submit a corrected version
              </Link>
            )}
          </div>
        )}
      </article>

      <section className="mt-6" aria-labelledby="versions-heading">
        <h2 id="versions-heading" className="mb-3 text-lg font-semibold text-slate-900">Other versions</h2>
        {versions ? (
          otherVersions.length > 0 ? <SubmissionHistory submissions={otherVersions} /> : <p className="text-sm text-slate-500">This is the only version.</p>
        ) : (
          <p className="text-sm text-slate-500">Loading…</p>
        )}
      </section>

      {dialog && (
        <ReviewDialog kind={dialog} submission={submission} onClose={() => setDialog(null)} onDone={handleReviewed} />
      )}
    </main>
  );
}

export default SubmissionDetailsPage;
