import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import FormField, { focusFirstError } from '../components/FormField';
import { Alert, BackLink, Button, Card, ErrorState, LoadingState, PageContainer, PageHeader } from '../components/ui';
import { getSubmissions, getTask, submitEvidence } from '../services/api';
import { EVIDENCE_TYPES, formatBytes, getSubmitBlocker, validateEvidenceForm } from '../utils/submissions';

const DESCRIPTIONS = {
  image: 'A screenshot or photo',
  pdf: 'A report or document',
  url: 'A deployed page, pull request…',
};

function SubmitEvidencePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [form, setForm] = useState({ type: 'image', file: null, url: '', description: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [progress, setProgress] = useState(null); // null when not uploading

  useEffect(() => {
    setLoadError('');
    Promise.all([getTask(id), getSubmissions(id)])
      .then(([taskData, submissionData]) => {
        setTask(taskData.task);
        setSubmissions(submissionData.submissions);
      })
      .catch((err) => setLoadError(err.message));
  }, [id, reloadKey]);

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const validationErrors = validateEvidenceForm(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return focusFirstError(validationErrors, form.type === 'url' ? ['url', 'description'] : ['file', 'description']);
    }

    const data = new FormData();
    data.append('type', form.type);
    data.append('description', form.description.trim());
    if (form.type === 'url') data.append('url', form.url.trim());
    else data.append('file', form.file);

    setProgress(0);
    try {
      const { submission } = await submitEvidence(id, data, setProgress);
      navigate(`/submissions/${submission.id}`, {
        replace: true,
        state: { flash: `Version ${submission.version} submitted. A reviewer will check it, and you'll be notified of the decision.` },
      });
    } catch (err) {
      // Keep the form filled in so the contributor can fix it or retry.
      setErrors(err.errors || {});
      setServerError(err.message);
      setProgress(null);
    }
  }

  const backLink = <BackLink to={`/tasks/${id}`}>Back to task</BackLink>;

  if (loadError) {
    return (
      <PageContainer size="sm">
        {backLink}
        <div className="mt-4">
          {/not found/i.test(loadError) ? (
            <Alert title={loadError} />
          ) : (
            <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
          )}
        </div>
      </PageContainer>
    );
  }
  if (!task) return <LoadingState className="py-24" />;

  const blocker = getSubmitBlocker(task, submissions);
  const latest = submissions[0];
  const uploading = progress !== null;
  const rule = EVIDENCE_TYPES[form.type];

  return (
    <PageContainer size="sm">
      <PageHeader back={backLink} title="Submit evidence"
        description={<>For <span className="font-medium text-slate-900">{task.title}</span> · version {(latest?.version || 0) + 1}</>} />

      {blocker ? (
        <p role="status" className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{blocker}</p>
      ) : (
        <Card as="form" onSubmit={handleSubmit} noValidate className="space-y-6 p-5 sm:p-6">
          {latest?.status === 'Rejected' && (
            <Alert tone="warning" title={`Version ${latest.version} was rejected`}>
              Submit a corrected version below; the earlier one stays in the history.
              {latest.review?.reason && <span className="mt-1 block">Reason: {latest.review.reason}</span>}
            </Alert>
          )}

          {serverError && <Alert>{serverError}</Alert>}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">Evidence type</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {Object.entries(EVIDENCE_TYPES).map(([type, { label }]) => (
                <label key={type}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white p-3 text-sm hover:border-slate-400 has-checked:border-brand-500 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-500 has-disabled:cursor-not-allowed has-disabled:opacity-60">
                  <input
                    type="radio"
                    name="type"
                    value={type}
                    checked={form.type === type}
                    disabled={uploading}
                    onChange={() => {
                      update({ type, file: null });
                      setErrors({});
                    }}
                    aria-label={label}
                    aria-describedby={`type-${type}-hint`}
                    className="mt-0.5 accent-brand-600"
                  />
                  <span>
                    <span className="block font-medium text-slate-900">{label}</span>
                    <span id={`type-${type}-hint`} className="block text-xs text-slate-500">{DESCRIPTIONS[type]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {form.type === 'url' ? (
            <FormField label="Link" name="url" type="url" placeholder="https://" hint={rule.hint}
              value={form.url} disabled={uploading} error={errors.url}
              onChange={(event) => update({ url: event.target.value })} />
          ) : (
            // key resets the input when switching between image and PDF
            <FormField key={form.type} label={`${rule.label} file`} name="file" type="file" accept={rule.accept}
              disabled={uploading} error={errors.file}
              hint={form.file ? `${form.file.name} · ${formatBytes(form.file.size)}` : rule.hint}
              onChange={(event) => update({ file: event.target.files[0] || null })} />
          )}

          <div>
            <FormField label="Description (optional)" name="description" as="textarea" rows={4}
              value={form.description} disabled={uploading} error={errors.description}
              placeholder="What does this evidence show? Anything the reviewer should know?"
              onChange={(event) => update({ description: event.target.value })} />
            <p className={`mt-1 text-right text-xs ${form.description.length > 1000 ? 'text-red-600' : 'text-slate-500'}`}>
              {form.description.length}/1000
            </p>
          </div>

          {uploading && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar"
                aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                <div className="h-full bg-brand-600 transition-[width] motion-reduce:transition-none" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500" aria-live="polite">
                {progress < 100 ? `Uploading… ${progress}%` : 'Processing…'}
              </p>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" disabled={uploading} onClick={() => navigate(`/tasks/${id}`)}>Cancel</Button>
            <Button type="submit" disabled={uploading} busy={uploading}>
              {uploading ? 'Submitting…' : 'Submit evidence'}
            </Button>
          </div>
        </Card>
      )}
    </PageContainer>
  );
}

export default SubmitEvidencePage;
