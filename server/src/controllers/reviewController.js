const mongoose = require('mongoose');
const Submission = require('../models/Submission');
const Task = require('../models/Task');
const httpError = require('../utils/httpError');
const { recordAudit, notify } = require('../services/activity');
const { findVisibleTask } = require('./taskController');

const REVIEW_POPULATE = [
  { path: 'submittedBy', select: 'name email' },
  { path: 'review.reviewer', select: 'name email' },
  { path: 'task', select: 'title status priority deadline assignedTo' },
];

const DECISIONS = ['Approved', 'Rejected'];
const MIN_REJECTION_REASON = 10;

// GET /api/reviews/queue: everything awaiting review, oldest first.
async function listQueue(req, res) {
  const submissions = await Submission.find({ status: 'Pending Review' })
    .sort({ createdAt: 1 })
    .populate(REVIEW_POPULATE);
  res.json({ submissions });
}

// GET /api/reviews/history?decision=Approved|Rejected: past decisions, newest first.
async function listHistory(req, res) {
  const decision = typeof req.query.decision === 'string' ? req.query.decision : '';
  if (decision && !DECISIONS.includes(decision)) {
    throw httpError(400, 'Invalid filters', { decision: 'Decision must be Approved or Rejected' });
  }

  const submissions = await Submission.find({ status: decision || { $in: DECISIONS } })
    .sort({ 'review.reviewedAt': -1 })
    .populate(REVIEW_POPULATE);
  res.json({ submissions });
}

function readReason(body, decision) {
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (decision === 'Rejected' && reason.length < MIN_REJECTION_REASON) {
    return {
      error: reason
        ? `Explain the rejection in at least ${MIN_REJECTION_REASON} characters`
        : 'A reason is required to reject a submission',
    };
  }
  if (reason.length > 1000) return { error: 'Reason must be at most 1000 characters' };
  return { value: reason };
}

// The only way a submission leaves "Pending Review":
//   Pending Review -> Approved  (task -> Completed)
//   Pending Review -> Rejected  (task stays In Progress; the contributor resubmits)
async function decide(req, res, decision) {
  const { value: reason, error } = readReason(req.body, decision);
  if (error) throw httpError(400, 'Validation failed', { reason: error });

  const submission = mongoose.isValidObjectId(req.params.id) ? await Submission.findById(req.params.id) : null;
  if (!submission) throw httpError(404, 'Submission not found');
  try {
    await findVisibleTask(submission.task, req.user);
  } catch {
    throw httpError(404, 'Submission not found');
  }

  const review = { reviewer: req.user._id, decision, reason, reviewedAt: new Date() };

  // A single atomic update that only matches while the submission is still
  // pending. If two reviewers click at the same moment, MongoDB applies one
  // update and the other matches nothing, so it gets a 409 below.
  const updated = await Submission.findOneAndUpdate(
    { _id: submission._id, status: 'Pending Review' },
    { $set: { status: decision, review } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const { status } = await Submission.findById(submission._id).select('status');
    throw httpError(409, `This submission has already been ${status.toLowerCase()}`);
  }

  if (decision === 'Approved') {
    try {
      await Task.updateOne({ _id: updated.task }, { $set: { status: 'Completed' } });
    } catch (err) {
      // Keep both records in step: if the task can't be completed, undo the
      // approval so the submission can be reviewed again.
      await Submission.updateOne(
        { _id: updated._id, 'review.reviewedAt': review.reviewedAt },
        { $set: { status: 'Pending Review' }, $unset: { review: 1 } }
      ).catch(() => {});
      throw err;
    }
  }

  await updated.populate(REVIEW_POPULATE);

  // Recorded only once the decision and the task update have both succeeded.
  const approved = decision === 'Approved';
  const title = updated.task?.title || 'your task';
  await Promise.all([
    recordAudit({
      actor: req.user._id,
      action: approved ? 'submission.approved' : 'submission.rejected',
      task: submission.task,
      submission: updated._id,
      details: { version: updated.version, ...(reason && { reason }) },
    }),
    notify({
      recipient: updated.submittedBy._id,
      type: approved ? 'submission.approved' : 'submission.rejected',
      message: approved
        ? `Version ${updated.version} of "${title}" was approved`
        : `Version ${updated.version} of "${title}" was rejected: ${reason}`.slice(0, 300),
      task: submission.task,
      submission: updated._id,
    }),
  ]);

  res.json({ submission: updated });
}

const approveSubmission = (req, res) => decide(req, res, 'Approved');
const rejectSubmission = (req, res) => decide(req, res, 'Rejected');

module.exports = { listQueue, listHistory, approveSubmission, rejectSubmission, MIN_REJECTION_REASON };
