import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import FormField, { focusFirstError } from '../components/FormField';
import { Alert, BackLink, Button, ButtonLink, Card, ErrorState, LoadingState, PageContainer, PageHeader } from '../components/ui';
import { createTask, getTask, getTasks, getUsers, updateTask } from '../services/api';
import { TASK_PRIORITIES, toDateTimeLocal, validateTaskForm } from '../utils/tasks';

const EMPTY_FORM = { title: '', description: '', assignedTo: '', priority: 'Medium', deadline: '' };
const FIELDS = ['title', 'description', 'assignedTo', 'priority', 'deadline'];

function toForm(task) {
  return {
    title: task.title,
    description: task.description,
    assignedTo: task.assignedTo?.id || '',
    priority: task.priority,
    deadline: toDateTimeLocal(task.deadline),
  };
}

// Open (not completed) tasks per contributor id, to help the admin choose who to assign.
function countOpenTasks(tasks) {
  const counts = {};
  for (const task of tasks) {
    if (task.assignedTo && task.status !== 'Completed') counts[task.assignedTo.id] = (counts[task.assignedTo.id] || 0) + 1;
  }
  return counts;
}

// Create (/admin/tasks/new) and edit (/admin/tasks/:id/edit) share this form.
function TaskFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [original, setOriginal] = useState(null); // loaded task, to send only what changed
  const [contributors, setContributors] = useState([]);
  const [openCounts, setOpenCounts] = useState({});
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    Promise.all([getUsers(), isEdit ? getTask(id) : null])
      .then(([usersData, taskData]) => {
        setContributors(usersData.users.filter((user) => user.role === 'contributor'));
        if (taskData) {
          setForm(toForm(taskData.task));
          setOriginal(toForm(taskData.task));
        }
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
    // Workload is a hint only: the form works without it.
    getTasks()
      .then((data) => setOpenCounts(countOpenTasks(data.tasks)))
      .catch(() => {});
  }, [id, isEdit, reloadKey]);

  const handleChange = (event) => setForm({ ...form, [event.target.name]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const deadlineChanged = !isEdit || form.deadline !== original.deadline;
    const validationErrors = validateTaskForm(form, { checkFuture: deadlineChanged });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return focusFirstError(validationErrors, FIELDS);

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      assignedTo: form.assignedTo,
      priority: form.priority,
      deadline: new Date(form.deadline).toISOString(),
    };

    // When editing, send only changed fields: an unchanged past deadline
    // would otherwise fail the "must be in the future" check.
    const changes = isEdit
      ? Object.fromEntries(Object.entries(payload).filter(([field]) => form[field] !== original[field]))
      : payload;

    if (isEdit && Object.keys(changes).length === 0) {
      navigate(`/tasks/${id}`, { state: { flash: 'No changes to save.' } });
      return;
    }

    setSubmitting(true);
    try {
      const { task } = isEdit ? await updateTask(id, changes) : await createTask(changes);
      const assignee = contributors.find((user) => user.id === form.assignedTo);
      const flash = isEdit
        ? 'Changes saved.'
        : `Task created${assignee ? ` and assigned to ${assignee.name}. They've been notified` : ''}.`;
      navigate(`/tasks/${task.id}`, { state: { flash } });
    } catch (err) {
      setErrors(err.errors || {});
      setServerError(err.message);
      setSubmitting(false);
      if (err.errors) focusFirstError(err.errors, FIELDS);
    }
  }

  const cancelTo = isEdit ? `/tasks/${id}` : '/admin/tasks';
  const header = (
    <PageHeader
      back={<BackLink to={cancelTo}>{isEdit ? 'Back to task' : 'Back to tasks'}</BackLink>}
      title={isEdit ? 'Edit task' : 'New task'}
      description={isEdit ? 'Change the details or reassign the task.' : 'Describe the work and choose who does it.'}
    />
  );

  if (loading) return <LoadingState className="py-24" />;
  if (loadError) {
    return (
      <PageContainer size="sm">
        {header}
        <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
      </PageContainer>
    );
  }

  return (
    <PageContainer size="sm">
      {header}

      {serverError && <Alert className="mb-4">{serverError}</Alert>}

      <Card as="form" onSubmit={handleSubmit} noValidate className="space-y-5 p-5 sm:p-6">
        <FormField label="Title" name="title" value={form.title} onChange={handleChange} error={errors.title} maxLength={120} />
        <div>
          <FormField label="Description" name="description" as="textarea" rows={5}
            hint="What needs to be done, and what evidence will prove it."
            value={form.description} onChange={handleChange} error={errors.description} />
          <p className={`mt-1 text-right text-xs ${form.description.length > 2000 ? 'text-red-600' : 'text-slate-500'}`}>
            {form.description.length}/2000
          </p>
        </div>

        <FormField label="Assign to" name="assignedTo" as="select"
          hint={contributors.length > 0 ? 'Open task counts are shown to help balance the work.' : undefined}
          value={form.assignedTo} onChange={handleChange} error={errors.assignedTo}>
          <option value="">Choose a contributor</option>
          {contributors.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} ({user.email}){openCounts[user.id] ? ` · ${openCounts[user.id]} open` : ''}
            </option>
          ))}
        </FormField>
        {contributors.length === 0 && (
          <Alert tone="warning">There are no contributors yet. New accounts are contributors by default.</Alert>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Priority" name="priority" as="select"
            value={form.priority} onChange={handleChange} error={errors.priority}>
            {TASK_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
          </FormField>
          <FormField label="Deadline" name="deadline" type="datetime-local"
            value={form.deadline} onChange={handleChange} error={errors.deadline} />
        </div>

        {isEdit && (
          <p className="text-xs text-slate-500">
            Status isn&apos;t edited here: it follows the contributor&apos;s evidence and the review decision.
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <ButtonLink to={cancelTo} variant="secondary">Cancel</ButtonLink>
          <Button type="submit" disabled={submitting} busy={submitting}>
            {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      </Card>
    </PageContainer>
  );
}

export default TaskFormPage;
