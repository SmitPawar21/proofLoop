const mongoose = require('mongoose');

const ACTIONS = [
  'task.created',
  'task.assigned',
  'task.updated',
  'task.started',
  'task.deleted',
  'submission.submitted',
  'submission.resubmitted',
  'submission.approved',
  'submission.rejected',
];

// Append-only record of what happened. Written only by server code
// (services/activity.js), never from request bodies.
const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ACTIONS, required: true },
    // Kept even after the task is deleted, so the trail survives.
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
    submission: { type: mongoose.Schema.Types.ObjectId, ref: 'Submission' },
    // A snapshot of what changed, e.g. { from, to } or { version, reason }.
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    minimize: false,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

auditLogSchema.index({ task: 1, createdAt: -1 });
// The admin overview's "recent activity" feed reads newest first across all tasks.
auditLogSchema.index({ createdAt: -1 });

// Guard against accidental changes from application code. (There are also no
// API endpoints that edit or delete audit records.)
const appendOnly = () => {
  throw new Error('Audit records are append-only');
};
const queryOps = ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace',
  'deleteOne', 'deleteMany', 'findOneAndDelete'];
auditLogSchema.pre(queryOps, { query: true, document: false }, appendOnly);
auditLogSchema.pre(['updateOne', 'deleteOne'], { document: true, query: false }, appendOnly);
auditLogSchema.pre('save', function blockEdits() {
  if (!this.isNew) appendOnly();
});

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
module.exports.ACTIONS = ACTIONS;
