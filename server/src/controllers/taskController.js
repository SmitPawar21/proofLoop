const mongoose = require('mongoose');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const cloudinary = require('../services/cloudinary');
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

async function ensureContributor(id) {
  if (!(await User.exists({ _id: id, role: 'contributor' }))) {
    throw httpError(400, 'Validation failed', { assignedTo: ASSIGNEE_ERROR });
  }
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
  await ensureContributor(data.assignedTo);

  const task = await Task.create({ ...data, createdBy: req.user._id, status: 'Assigned' });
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
  if (data.assignedTo) {
    await ensureContributor(data.assignedTo);
    // The pending evidence belongs to the current assignee, so wait for its review.
    const changing = data.assignedTo !== task.assignedTo.toString();
    if (changing && (await Submission.exists({ task: task._id, status: 'Pending Review' }))) {
      throw httpError(409, 'This task has evidence awaiting review. Reassign it after the review');
    }
  }

  Object.assign(task, data);
  await task.save();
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
  await task.deleteOne();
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
