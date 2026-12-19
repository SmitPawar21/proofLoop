// Writes audit records and notifications as side effects of business actions.
// Controllers call these only after the action itself has succeeded. A failure
// here is logged but doesn't undo or fail the action the user already completed.
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');

async function writeSafely(label, write) {
  try {
    await write();
  } catch (err) {
    console.error(`${label} failed:`, err.message);
  }
}

// entries: one { actor, action, task, submission?, details? } or an array of them.
function recordAudit(entries) {
  return writeSafely('Audit log write', () => AuditLog.insertMany([].concat(entries)));
}

// { recipient, type, message, task?, submission? }
function notify(notification) {
  return writeSafely('Notification write', () => Notification.create(notification));
}

module.exports = { recordAudit, notify };
