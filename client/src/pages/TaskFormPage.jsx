import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import FormField from '../components/FormField';
import { createTask, getTask, getUsers, updateTask } from '../services/api';
import { TASK_PRIORITIES, TASK_STATUSES, toDateTimeLocal, validateTaskForm } from '../utils/tasks';

const EMPTY_FORM = { title: '', description: '', assignedTo: '', priority: 'Medium', deadline: '', status: 'Assigned' };

function toForm(task) {
  return {
    title: task.title,
    description: task.description,
    assignedTo: task.assignedTo?.id || '',
    priority: task.priority,
    deadline: toDateTimeLocal(task.deadline),
    status: task.status,
  };
}

// Create (/admin/tasks/new) and edit (/admin/tasks/:id/edit) share this form.
function TaskFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [original, setOriginal] = useState(null); // loaded task, to send only what changed
  const [contributors, setContributors] = useState([]);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([getUsers(), isEdit ? getTask(id) : null])
      .then(([usersData, taskData]) => {
        setContributors(usersData.users.filter((user) => user.role === 'contributor'));
        if (taskData) {
          setForm(toForm(taskData.task));
          setOriginal(toForm(taskData.task));
        }
      })
      .catch((err) => setServerError(err.message))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const handleChange = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const deadlineChanged = !isEdit || form.deadline !== original.deadline;
    const validationErrors = validateTaskForm(form, { checkFuture: deadlineChanged });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      assignedTo: form.assignedTo,
      priority: form.priority,
      deadline: new Date(form.deadline).toISOString(),
    };
    if (isEdit) payload.status = form.status;

    // When editing, send only changed fields: an unchanged past deadline
    // would otherwise fail the "must be in the future" check.
    const changes = isEdit
      ? Object.fromEntries(Object.entries(payload).filter(([field]) => form[field] !== original[field]))
      : payload;

    if (isEdit && Object.keys(changes).length === 0) {
      navigate(`/tasks/${id}`);
      return;
    }

    setSubmitting(true);
    try {
      const { task } = isEdit ? await updateTask(id, changes) : await createTask(changes);
      navigate(`/tasks/${task.id}`);
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
      setSubmitting(false);
    }
  }

  if (loading) return <p className="p-6 text-center text-slate-500">Loading…</p>;

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="mb-4 text-2xl font-semibold text-slate-900">{isEdit ? 'Edit task' : 'New task'}</h1>

      {serverError && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        <FormField label="Title" name="title" value={form.title} onChange={handleChange} error={errors.title} />
        <FormField label="Description" name="description" as="textarea" rows={5}
          value={form.description} onChange={handleChange} error={errors.description} />

        <FormField label="Assign to" name="assignedTo" as="select"
          value={form.assignedTo} onChange={handleChange} error={errors.assignedTo}>
          <option value="">Choose a contributor</option>
          {contributors.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} ({user.email})
            </option>
          ))}
        </FormField>
        {contributors.length === 0 && (
          <p className="-mt-2 text-sm text-amber-700">
            There are no contributors yet. New accounts are contributors by default.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Priority" name="priority" as="select"
            value={form.priority} onChange={handleChange} error={errors.priority}>
            {TASK_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
          </FormField>
          <FormField label="Deadline" name="deadline" type="datetime-local"
            value={form.deadline} onChange={handleChange} error={errors.deadline} />
        </div>

        {isEdit && (
          <FormField label="Status" name="status" as="select"
            value={form.status} onChange={handleChange} error={errors.status}>
            {TASK_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </FormField>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button type="submit" disabled={submitting}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60">
            {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create task'}
          </button>
          <Link to={isEdit ? `/tasks/${id}` : '/admin'} className="text-sm text-slate-600 hover:underline">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}

export default TaskFormPage;
