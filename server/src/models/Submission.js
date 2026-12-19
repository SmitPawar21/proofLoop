const mongoose = require('mongoose');

const TYPES = ['image', 'pdf', 'url'];
const STATUSES = ['Pending Review', 'Approved', 'Rejected'];

// One row per submission. A correction after rejection is a new row with the
// next version number, so earlier versions stay as history.
const submissionSchema = new mongoose.Schema(
  {
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: Number, required: true, min: 1 },
    type: { type: String, enum: TYPES, required: true },
    // Cloudinary URL for files, the contributor's link for type "url".
    url: { type: String, required: true },
    // Metadata about uploaded files only. The file itself lives in Cloudinary.
    file: {
      publicId: String,
      resourceType: String,
      originalName: String,
      mimeType: String,
      size: Number,
    },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: STATUSES, default: 'Pending Review' },
    // Set once, together with status, when a reviewer decides. Never changed after.
    review: {
      reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      decision: { type: String, enum: ['Approved', 'Rejected'] },
      reason: { type: String, trim: true, maxlength: 1000 },
      reviewedAt: Date,
    },
  },
  {
    timestamps: true, // createdAt is the submission time
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (ret.file) {
          // Cloudinary storage details are internal to the server.
          delete ret.file.publicId;
          delete ret.file.resourceType;
        }
        return ret;
      },
    },
  }
);

// Version numbers are unique per task; this also stops two simultaneous
// submissions from getting the same number.
submissionSchema.index({ task: 1, version: 1 }, { unique: true });
// Review queue (oldest pending first) and review history (latest decisions first).
submissionSchema.index({ status: 1, createdAt: 1 });
submissionSchema.index({ 'review.reviewedAt': -1 });

const Submission = mongoose.model('Submission', submissionSchema);

module.exports = Submission;
module.exports.TYPES = TYPES;
module.exports.STATUSES = STATUSES;
