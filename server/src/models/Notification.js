const mongoose = require('mongoose');

const TYPES = ['task.assigned', 'submission.approved', 'submission.rejected'];

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
    submission: { type: mongoose.Schema.Types.ObjectId, ref: 'Submission' },
    readAt: { type: Date, default: null }, // null means unread
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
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

// "My notifications, newest first" and "my unread count" both use this index.
notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
module.exports.TYPES = TYPES;
