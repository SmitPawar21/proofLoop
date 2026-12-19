const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const httpError = require('../utils/httpError');

// Every query is filtered by recipient, so users only ever see or change their own.
const mine = (req) => ({ recipient: req.user._id });
const unreadCount = (req) => Notification.countDocuments({ ...mine(req), readAt: null });

const LIST_LIMIT = 50;

// GET /api/notifications: latest notifications plus the unread count.
async function listNotifications(req, res) {
  const [notifications, unread] = await Promise.all([
    Notification.find(mine(req)).sort({ createdAt: -1 }).limit(LIST_LIMIT),
    unreadCount(req),
  ]);
  res.json({ notifications, unreadCount: unread });
}

// GET /api/notifications/unread-count: the cheap call the navbar polls.
async function getUnreadCount(req, res) {
  res.json({ unreadCount: await unreadCount(req) });
}

// PATCH /api/notifications/:id/read. Marking an already-read one again is a no-op.
async function markRead(req, res) {
  const notification = mongoose.isValidObjectId(req.params.id)
    ? await Notification.findOne({ _id: req.params.id, ...mine(req) })
    : null;
  // Someone else's notification looks exactly like a missing one.
  if (!notification) throw httpError(404, 'Notification not found');

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }
  res.json({ notification, unreadCount: await unreadCount(req) });
}

// PATCH /api/notifications/read-all
async function markAllRead(req, res) {
  const result = await Notification.updateMany({ ...mine(req), readAt: null }, { $set: { readAt: new Date() } });
  res.json({ updated: result.modifiedCount, unreadCount: 0 });
}

module.exports = { listNotifications, getUnreadCount, markRead, markAllRead };
