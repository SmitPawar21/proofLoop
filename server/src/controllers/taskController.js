const mongoose = require('mongoose');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const cloudinary = require('../services/cloudinary');
const Notification = require('../models/Notification');
const { recordAudit, notify } = require('../services/activity');
const User = require('../models/User');
const httpError = require('../utils/httpError');
const { validateTask, validateFilters, ASSIGNEE_ERROR } = require('../validators/taskValidators');

const hasErrors = (errors) => Object.keys(errors).length > 0;

const POPULATE = [
  { path: 'assignedTo', select: 'name email role' },
  { path: 'createdBy', select: 'name email' },
];

// Reviewers see tasks where work has started: those are the ones that will
// reach review once evidence submission exists.
const REVIEWER_STATUSES = ['In Progress', 'Completed'];

// The tasks a user is allowed to see. Every read goes through this.
function visibleTo(user) {
  switch (user.role) {
    case 'admin':
      return {};
    case 'contributor':
      return { assignedTo: user._id };
    case 'reviewer':
      return { status: { $in: REVIEWER_STATUSES } };
    default:
      return { _id: null }; // unknown role: nothing
  }
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildListQuery(user, query) {
  const { filters, errors } = validateFilters(query);
  if (hasErrors(errors)) throw httpError(400, 'Invalid filters', errors);

  const conditions = [visibleTo(user)];
  if (filters.status) conditions.push({ status: filters.status });
  if (filters.priority) conditions.push({ priority: filters.priority });
  if (filters.search) {
    const pattern = new RegExp(escapeRegex(filters.search), 'i');
    conditions.push({ $or: [{ title: pattern }, { description: pattern }] });
  }
  return { $and: conditions };
}

// Unknown IDs and tasks the user can't see both return 404,
// so nobody can probe which task IDs exist.
async function findVisibleTask(id, user) {
  const task = mongoose.isValidObjectId(id)
    ? await Task.findOne({ $and: [{ _id: id }, visibleTo(user)] })
    : null;
  if (!task) throw httpError(404, 'Task not found');
  return task;
}

// Returns the contributor (id and name), or fails validation.
async function ensureContributor(id) {
  const user = await User.findOne({ _id: id, role: 'contributor' }).select('name');
  if (!user) throw httpError(400, 'Validation failed', { assignedTo: ASSIGNEE_ERROR });
  return user;
}

const person = (user) => ({ id: user.id, name: user.name });

function notifyAssignee(task, assignee, actor) {
  return notify({
    recipient: assignee._id,
    type: 'task.assigned',
    message: `${actor.name} assigned you "${task.title}"`,
    task: task._id,
  });
}

// Field-by-field differences for the audit trail. Description text isn't
// copied into the log; only the fact that it changed.
function describeChanges(task, data) {
  const changes = {};
  for (const field of ['title', 'description', 'priority', 'deadline']) {
    if (data[field] === undefined) continue;
    const before = field === 'deadline' ? task.deadline.toISOString() : task[field];
    const after = field === 'deadline' ? data.deadline.toISOString() : data[field];
    if (before === after) continue;
    changes[field] = field === 'description' ? { changed: true } : { from: before, to: after };
  }
  return changes;
}

// GET /api/tasks: every role, filtered by what they may see.
// GET /api/tasks/my: contributors; same filter, which for them is their own tasks.
async function listTasks(req, res) {
  const tasks = await Task.find(buildListQuery(req.user, req.query))
    .sort({ deadline: 1 })
    .populate(POPULATE);
  res.json({ tasks });
}

async function getTask(req, res) {
  const task = await findVisibleTask(req.params.id, req.user);
  res.json({ task: await task.populate(POPULATE) });
}

async function createTask(req, res) {
  const { data, errors } = validateTask(req.body);
  if (hasErrors(errors)) throw httpError(400, 'Validation failed', errors);
  const assignee = await ensureContributor(data.assignedTo);

  const task = await Task.create({ ...data, createdBy: req.user._id, status: 'Assigned' });

  const base = { actor: req.user._id, task: task._id };
  await Promise.all([
    recordAudit([
      { ...base, action: 'task.created', details: { title: task.title, priority: task.priority, deadline: task.deadline } },
      { ...base, action: 'task.assigned', details: { to: person(assignee) } },
    ]),
    notifyAssignee(task, assignee, req.user),
  ]);

  res.status(201).json({ task: await task.populate(POPULATE) });
}

async function updateTask(req, res) {
  const { data, errors } = validateTask(req.body, { partial: true });
  if (hasErrors(errors)) throw httpError(400, 'Validation failed', errors);
  if (Object.keys(data).length === 0) throw httpError(400, 'Provide at least one field to update');

  const task = await findVisibleTask(req.params.id, req.user);
  if (task.status === 'Completed') {
    throw httpError(409, 'Completed tasks cannot be edited: their evidence has been approved');
  }
  let newAssignee = null;
  if (data.assignedTo && data.assignedTo !== task.assignedTo.toString()) {
    newAssignee = await ensureContributor(data.assignedTo);
    // The pending evidence belongs to the current assignee, so wait for its review.
    if (await Submission.exists({ task: task._id, status: 'Pending Review' })) {
      throw httpError(409, 'This task has evidence awaiting review. Reassign it after the review');
    }
  } else if (data.assignedTo) {
    await ensureContributor(data.assignedTo); // unchanged, but still must be valid
  }

  const changes = describeChanges(task, data);
  const previousAssignee = newAssignee && (await User.findById(task.assignedTo).select('name'));

  Object.assign(task, data);
  await task.save();

  const base = { actor: req.user._id, task: task._id };
  const entries = [];
  if (Object.keys(changes).length > 0) entries.push({ ...base, action: 'task.updated', details: { changes } });
  if (newAssignee) {
    entries.push({
      ...base,
      action: 'task.assigned',
      details: { from: previousAssignee ? person(previousAssignee) : null, to: person(newAssignee) },
    });
  }
  await Promise.all([
    entries.length > 0 && recordAudit(entries),
    newAssignee && notifyAssignee(task, newAssignee, req.user),
  ]);

  res.json({ task: await task.populate(POPULATE) });
}

async function deleteTask(req, res) {
  const task = await findVisibleTask(req.params.id, req.user);

  // Remove the task's submissions and, best effort, their files in Cloudinary.
  const submissions = await Submission.find({ task: task._id, 'file.publicId': { $exists: true } });
  await Promise.allSettled(
    submissions.map((s) => cloudinary.deleteFile(s.file.publicId, s.file.resourceType))
  );
  await Submission.deleteMany({ task: task._id });
  // Notifications would point at a task that no longer exists. The audit
  // trail is kept, with the title, so the deletion itself stays on record.
  await Notification.deleteMany({ task: task._id });
  await task.deleteOne();
  await recordAudit({ actor: req.user._id, action: 'task.deleted', task: task._id, details: { title: task.title } });
  res.status(204).end();
}

// PATCH /api/tasks/:id/status: a contributor starts their own task.
// Assigned -> In Progress is the only move allowed for now. Completion will
// come from the review workflow.
async function updateMyTaskStatus(req, res) {
  if (req.body?.status !== 'In Progress') {
    throw httpError(400, 'Validation failed', { status: 'You can only move a task to In Progress' });
  }

  const task = await findVisibleTask(req.params.id, req.user);
  if (task.status !== 'Assigned') {
    throw httpError(409, `Task is already ${task.status}`);
  }

  task.status = 'In Progress';
  await task.save();
  await recordAudit({ actor: req.user._id, action: 'task.started', task: task._id });
  res.json({ task: await task.populate(POPULATE) });
}

module.exports = {
  listTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  updateMyTaskStatus,
  findVisibleTask,
  POPULATE,
};
