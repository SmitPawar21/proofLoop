const mongoose = require('mongoose');
const { PRIORITIES, STATUSES } = require('../models/Task');

const asString = (value) => (typeof value === 'string' ? value : '');

const ASSIGNEE_ERROR = 'Tasks can only be assigned to an existing contributor';

function checkText(value, label, max) {
  const text = asString(value).trim();
  if (!text) return { error: `${label} is required` };
  if (text.length > max) return { error: `${label} must be at most ${max} characters` };
  return { value: text };
}

function checkDeadline(value) {
  if (!value) return { error: 'Deadline is required' };
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return { error: 'Deadline must be a valid date' };
  if (date <= new Date()) return { error: 'Deadline must be in the future' };
  return { value: date };
}

// For create, every required field must be present.
// For update (partial: true), only the fields that were sent are checked.
// Fields not listed here (createdBy, _id, ...) are never read from the body.
function validateTask(body = {}, { partial = false } = {}) {
  const data = {};
  const errors = {};
  const sent = (field) => body[field] !== undefined;

  const apply = (field, result) => {
    if (result.error) errors[field] = result.error;
    else data[field] = result.value;
  };

  if (!partial || sent('title')) apply('title', checkText(body.title, 'Title', 120));
  if (!partial || sent('description')) apply('description', checkText(body.description, 'Description', 2000));
  if (!partial || sent('deadline')) apply('deadline', checkDeadline(body.deadline));

  if (!partial || sent('assignedTo')) {
    const id = asString(body.assignedTo);
    if (!id) errors.assignedTo = 'Choose a contributor';
    else if (!mongoose.isValidObjectId(id)) errors.assignedTo = ASSIGNEE_ERROR;
    else data.assignedTo = id;
  }

  // Priority is optional on create (defaults to Medium).
  if (sent('priority')) {
    if (PRIORITIES.includes(body.priority)) data.priority = body.priority;
    else errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}`;
  }

  // Status is never set from a request body. It changes only through the
  // explicit transitions: start task, submit evidence, review decision.
  if (partial && sent('status')) {
    errors.status = 'Task status changes automatically with evidence and reviews';
  }

  return { data, errors };
}

// Query string filters for task lists: ?search=&status=&priority=
function validateFilters(query = {}) {
  const errors = {};
  const filters = {
    search: asString(query.search).trim(),
    status: asString(query.status),
    priority: asString(query.priority),
  };

  if (filters.search.length > 100) errors.search = 'Search must be at most 100 characters';
  if (filters.status && !STATUSES.includes(filters.status)) {
    errors.status = `Status must be one of: ${STATUSES.join(', ')}`;
  }
  if (filters.priority && !PRIORITIES.includes(filters.priority)) {
    errors.priority = `Priority must be one of: ${PRIORITIES.join(', ')}`;
  }

  return { filters, errors };
}

module.exports = { validateTask, validateFilters, ASSIGNEE_ERROR };
