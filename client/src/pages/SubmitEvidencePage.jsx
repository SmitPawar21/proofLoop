import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import FormField from '../components/FormField';
import { getSubmissions, getTask, submitEvidence } from '../services/api';
import { EVIDENCE_TYPES, formatBytes, getSubmitBlocker, validateEvidenceForm } from '../utils/submissions';

function SubmitEvidencePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [task, setTask] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState({ type: 'image', file: null, url: '', description: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [progress, setProgress] = useState(null); // null when not uploading

  useEffect(() => {
    Promise.all([getTask(id), getSubmissions(id)])
      .then(([taskData, submissionData]) => {
        setTask(taskData.task);
        setSubmissions(submissionData.submissions);
      })
      .catch((err) => setLoadError(err.message));
  }, [id]);

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const validationErrors = validateEvidenceForm(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const data = new FormData();
    data.append('type', form.type);
    data.append('description', form.description.trim());
    if (form.type === 'url') data.append('url', form.url.trim());
    else data.append('file', form.file);

    setProgress(0);
    try {
      const { submission } = await submitEvidence(id, data, setProgress);
      navigate(`/submissions/${submission.id}`, { replace: true });
    } catch (err) {
      // Keep the form filled in so the contributor can fix it or retry.
      setErrors(err.errors || {});
      setServerError(err.message);
      setProgress(null);
    }
  }

  const backLink = (
    <Link to={`/tasks/${id}`} className="text-sm text-slate-600 hover:underline">
      ← Back to task
    </Link>
  );

  if (loadError) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        {backLink}
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>
      </main>
    );
  }
  if (!task) return <p className="p-6 text-center text-slate-500">Loading…</p>;

  const blocker = getSubmitBlocker(task, submissions);
  const latest = submissions[0];
  const uploading = progress !== null;
  const rule = EVIDENCE_TYPES[form.type];

  return (
    <main className="mx-auto max-w-2xl p-6">
      {backLink}
      <h1 className="mt-4 text-2xl font-semibold text-slate-900">Submit evidence</h1>
      <p className="mt-1 text-slate-600">
        For <span className="font-medium">{task.title}</span> · version {(latest?.version || 0) + 1}
      </p>

      {blocker ? (
        <p role="status" className="mt-6 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">{blocker}</p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5 rounded-lg border border-slate-200 bg-white p-6">
          {latest?.status === 'Rejected' && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Version {latest.version} was rejected. Submit a corrected version below; the earlier one stays in the history.
              {latest.review?.reason && <span className="mt-1 block">Reason: {latest.review.reason}</span>}
            </p>
          )}

          {serverError && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{serverError}</p>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">Evidence type</legend>
            <div className="flex gap-4">
              {Object.entries(EVIDENCE_TYPES).map(([type, { label }]) => (
                <label key={type} className="flex items-center gap-2 text-sm">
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
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          {form.type === 'url' ? (
            <FormField label="Link" name="url" type="url" placeholder="https://"
              value={form.url} disabled={uploading} error={errors.url}
              onChange={(event) => update({ url: event.target.value })} />
          ) : (
            <div>
              {/* key resets the input when switching between image and PDF */}
              <FormField key={form.type} label={`${rule.label} file`} name="file" type="file" accept={rule.accept}
                disabled={uploading} error={errors.file}
                onChange={(event) => update({ file: event.target.files[0] || null })} />
              <p className="mt-1 text-xs text-slate-500">
                {form.file ? `${form.file.name} · ${formatBytes(form.file.size)}` : rule.hint}
              </p>
            </div>
          )}

          <div>
            <FormField label="Description (optional)" name="description" as="textarea" rows={4}
              value={form.description} disabled={uploading} error={errors.description}
              placeholder="What does this evidence show?"
              onChange={(event) => update({ description: event.target.value })} />
            <p className="mt-1 text-right text-xs text-slate-500">{form.description.length}/1000</p>
          </div>

          {uploading && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar"
                aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                <div className="h-full bg-slate-900 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {progress < 100 ? `Uploading… ${progress}%` : 'Processing…'}
              </p>
            </div>
          )}

          <button type="submit" disabled={uploading}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
            {uploading ? 'Submitting…' : 'Submit evidence'}
          </button>
        </form>
      )}
    </main>
  );
}

export default SubmitEvidencePage;
