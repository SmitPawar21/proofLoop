const AuditLog = require('../models/AuditLog');
const Submission = require('../models/Submission');
const Task = require('../models/Task');
const { findVisibleTask } = require('./taskController');

// GET /api/tasks/:id/activity: the audit trail for one task, newest first.
// Anyone who can see the task can see its history.
async function listTaskActivity(req, res) {
  const task = await findVisibleTask(req.params.id, req.user);
  const activity = await AuditLog.find({ task: task._id })
    .sort({ createdAt: -1, _id: -1 })
    .populate('actor', 'name role');
  res.json({ activity });
}

const RECENT_DEFAULT = 20;
const RECENT_MAX = 50;

// GET /api/activity?limit=20: the latest audit records across all tasks (admins only).
// The task title comes from the task, or from the record itself once the task is deleted.
async function listRecentActivity(req, res) {
  const requested = Number.parseInt(req.query.limit, 10);
  const limit = Number.isNaN(requested) ? RECENT_DEFAULT : Math.min(Math.max(requested, 1), RECENT_MAX);
  const activity = await AuditLog.find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .populate('actor', 'name role')
    .populate('task', 'title status');
  res.json({ activity });
}

const GROUP_BY_STATUS = { $group: { _id: '$status', count: { $sum: 1 } } };
const countBy = (rows) => Object.fromEntries(rows.map((row) => [row._id, row.count]));
const sum = (counts) => Object.values(counts).reduce((total, n) => total + n, 0);

// Each role's numbers come from at most two aggregation queries, run in parallel.
// Nothing is stored: the counts are always computed from the current records.
const STATS = {
  async admin() {
    const [[tasks], submissions] = await Promise.all([
      Task.aggregate([
        {
          $facet: {
            byStatus: [GROUP_BY_STATUS],
            overdue: [{ $match: { status: { $ne: 'Completed' }, deadline: { $lt: new Date() } } }, { $count: 'n' }],
          },
        },
      ]),
      Submission.aggregate([GROUP_BY_STATUS]),
    ]);
    const taskCounts = countBy(tasks.byStatus);
    const submissionCounts = countBy(submissions);
    return {
      totalTasks: sum(taskCounts),
      assignedTasks: taskCounts.Assigned || 0,
      pendingReviews: submissionCounts['Pending Review'] || 0,
      approvedSubmissions: submissionCounts.Approved || 0,
      rejectedSubmissions: submissionCounts.Rejected || 0,
      overdueTasks: tasks.overdue[0]?.n || 0,
    };
  },

  async contributor(user) {
    const [tasks, submissions] = await Promise.all([
      Task.aggregate([{ $match: { assignedTo: user._id } }, GROUP_BY_STATUS]),
      Submission.aggregate([{ $match: { submittedBy: user._id } }, GROUP_BY_STATUS]),
    ]);
    const taskCounts = countBy(tasks);
    const submissionCounts = countBy(submissions);
    return {
      assignedTasks: taskCounts.Assigned || 0,
      inProgressTasks: taskCounts['In Progress'] || 0,
      pendingReviews: submissionCounts['Pending Review'] || 0,
      approvedSubmissions: submissionCounts.Approved || 0,
      rejectedSubmissions: submissionCounts.Rejected || 0,
    };
  },

  async reviewer(user) {
    const [result] = await Submission.aggregate([
      {
        $facet: {
          pending: [{ $match: { status: 'Pending Review' } }, { $count: 'n' }],
          mine: [{ $match: { 'review.reviewer': user._id } }, GROUP_BY_STATUS],
        },
      },
    ]);
    const mine = countBy(result.mine);
    return {
      pendingReviews: result.pending[0]?.n || 0,
      reviewedSubmissions: sum(mine),
      approvedSubmissions: mine.Approved || 0,
      rejectedSubmissions: mine.Rejected || 0,
    };
  },
};

// GET /api/stats: the dashboard numbers for the current user's role.
async function getStats(req, res) {
  const stats = await STATS[req.user.role](req.user);
  res.json({ role: req.user.role, stats });
}

module.exports = { listTaskActivity, listRecentActivity, getStats };
