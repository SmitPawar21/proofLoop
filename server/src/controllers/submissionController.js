const mongoose = require('mongoose');
const Submission = require('../models/Submission');
const cloudinary = require('../services/cloudinary');
const httpError = require('../utils/httpError');
const { recordAudit } = require('../services/activity');
const { findVisibleTask } = require('./taskController');
const { validateSubmission } = require('../validators/submissionValidators');

const POPULATE = [
  { path: 'submittedBy', select: 'name email' },
  { path: 'review.reviewer', select: 'name email' },
];

const hasErrors = (errors) => Object.keys(errors).length > 0;

// Why a new submission isn't allowed right now, or null if it is.
function submissionBlocker(task, latest) {
  if (task.status === 'Completed') return 'This task is already completed';
  if (latest?.status === 'Approved') return 'Your evidence has been approved. It can no longer be changed';
  if (latest?.status === 'Pending Review') return 'Your previous submission is still awaiting review';
  return null;
}

// POST /api/tasks/:id/submissions (contributor, multipart or JSON)
async function createSubmission(req, res) {
  // 404 unless the task exists and is assigned to this contributor.
  const task = await findVisibleTask(req.params.id, req.user);

  const { data, errors } = validateSubmission(req.body, req.file);
  if (hasErrors(errors)) throw httpError(400, 'Validation failed', errors);

  const latest = await Submission.findOne({ task: task._id }).sort({ version: -1 });
  const blocker = submissionBlocker(task, latest);
  if (blocker) throw httpError(409, blocker);

  // Every check has passed, so only now is the file sent to Cloudinary.
  let file;
  if (data.type !== 'url') {
    if (!cloudinary.isConfigured()) {
      throw httpError(503, 'File uploads are not configured on the server. Submit a link instead');
    }
    try {
      const result = await cloudinary.uploadFile(req.file.buffer, { kind: data.type, taskId: task.id });
      file = {
        publicId: result.public_id,
        resourceType: result.resource_type,
        originalName: req.file.originalname,
        mimeType: data.mimeType,
        size: req.file.size,
      };
      data.url = result.secure_url;
    } catch (err) {
      console.error('Cloudinary upload failed:', err.message);
      throw httpError(502, 'The file could not be uploaded. Please try again');
    }
  }

  let submission;
  try {
    submission = await Submission.create({
      task: task._id,
      submittedBy: req.user._id,
      version: (latest?.version || 0) + 1,
      type: data.type,
      url: data.url,
      file,
      description: data.description,
    });
  } catch (err) {
    // Saving failed after the upload: remove the file so it isn't orphaned.
    if (file) await cloudinary.deleteFile(file.publicId, file.resourceType).catch(() => {});
    if (err.code === 11000) throw httpError(409, 'Another submission was made at the same time. Refresh and try again');
    throw err;
  }

  // Submitting evidence means work has started.
  if (task.status === 'Assigned') {
    task.status = 'In Progress';
    await task.save();
  }

  await recordAudit({
    actor: req.user._id,
    action: submission.version === 1 ? 'submission.submitted' : 'submission.resubmitted',
    task: task._id,
    submission: submission._id,
    details: { version: submission.version, type: submission.type },
  });

  res.status(201).json({ submission: await submission.populate(POPULATE) });
}

// GET /api/tasks/:id/submissions: full history, newest first.
async function listSubmissions(req, res) {
  const task = await findVisibleTask(req.params.id, req.user);
  const submissions = await Submission.find({ task: task._id }).sort({ version: -1 }).populate(POPULATE);
  res.json({ submissions });
}

// GET /api/submissions/:id: visible to anyone who can see the task.
async function getSubmission(req, res) {
  const submission = mongoose.isValidObjectId(req.params.id)
    ? await Submission.findById(req.params.id)
    : null;
  if (!submission) throw httpError(404, 'Submission not found');

  try {
    await findVisibleTask(submission.task, req.user);
  } catch {
    throw httpError(404, 'Submission not found');
  }

  await submission.populate([...POPULATE, { path: 'task', select: 'title status assignedTo' }]);
  res.json({ submission });
}

module.exports = { createSubmission, listSubmissions, getSubmission };
