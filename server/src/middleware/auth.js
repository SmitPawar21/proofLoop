const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');
const httpError = require('../utils/httpError');

// Requires a valid "Authorization: Bearer <token>" header and loads the user into req.user.
async function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw httpError(401, 'Authentication required');
  }

  let payload;
  try {
    // verify() checks the signature and the `exp` claim.
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError' ? 'Session expired. Please log in again' : 'Invalid token';
    throw httpError(401, message);
  }

  const user = mongoose.isValidObjectId(payload.sub) ? await User.findById(payload.sub) : null;
  if (!user) throw httpError(401, 'User no longer exists');

  req.user = user;
  next();
}

// Use after authenticate: authorize('admin'), authorize('admin', 'reviewer'), ...
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) throw httpError(401, 'Authentication required');
    if (!roles.includes(req.user.role)) {
      throw httpError(403, 'You do not have permission to perform this action');
    }
    next();
  };
}

module.exports = { authenticate, authorize };
