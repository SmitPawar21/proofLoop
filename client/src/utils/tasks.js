export const TASK_STATUSES = ['Assigned', 'In Progress', 'Completed'];
export const TASK_PRIORITIES = ['Low', 'Medium', 'High'];

export function isOverdue(task) {
  return task.status !== 'Completed' && new Date(task.deadline) < new Date();
}

export function formatDate(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// <input type="datetime-local"> works in local time without a timezone: "YYYY-MM-DDTHH:mm".
export function toDateTimeLocal(value) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

// Mirrors the server rules for instant feedback. `checkFuture` is off when
// editing a task whose deadline wasn't changed, so overdue tasks stay editable.
export function validateTaskForm(form, { checkFuture = true } = {}) {
  const errors = {};
  const title = form.title.trim();
  const description = form.description.trim();

  if (!title) errors.title = 'Title is required';
  else if (title.length > 120) errors.title = 'Title must be at most 120 characters';

  if (!description) errors.description = 'Description is required';
  else if (description.length > 2000) errors.description = 'Description must be at most 2000 characters';

  if (!form.assignedTo) errors.assignedTo = 'Choose a contributor';

  const deadline = new Date(form.deadline);
  if (!form.deadline) errors.deadline = 'Deadline is required';
  else if (Number.isNaN(deadline.getTime())) errors.deadline = 'Deadline must be a valid date';
  else if (checkFuture && deadline <= new Date()) errors.deadline = 'Deadline must be in the future';

  return errors;
}
