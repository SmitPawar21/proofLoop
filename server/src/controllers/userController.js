const mongoose = require('mongoose');
const User = require('../models/User');
const Task = require('../models/Task');
const httpError = require('../utils/httpError');

async function listUsers(req, res) {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users });
}

async function updateRole(req, res) {
  const { id } = req.params;
  const { role } = req.body || {};

  if (!User.ROLES.includes(role)) {
    throw httpError(400, 'Validation failed', { role: `Role must be one of: ${User.ROLES.join(', ')}` });
  }
  if (!mongoose.isValidObjectId(id)) throw httpError(404, 'User not found');
  // Stops an admin from accidentally removing their own admin access.
  if (id === req.user.id) throw httpError(400, 'You cannot change your own role');

  const user = await User.findById(id);
  if (!user) throw httpError(404, 'User not found');

  // Tasks may only belong to contributors, so open tasks must be reassigned first.
  if (user.role === 'contributor' && role !== 'contributor') {
    const openTasks = await Task.countDocuments({ assignedTo: user._id, status: { $ne: 'Completed' } });
    if (openTasks > 0) {
      throw httpError(409, `Reassign this user's ${openTasks} open task(s) before changing their role`);
    }
  }

  user.role = role;
  await user.save();
  res.json({ user });
}

module.exports = { listUsers, updateRole };
