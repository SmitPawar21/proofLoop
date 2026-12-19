const env = require('../config/env');

// Catches requests that did not match any route.
function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

// Express recognises error handlers by their four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || err.status || 500;
  const isServerError = statusCode >= 500;

  if (isServerError && env.nodeEnv !== 'test') {
    console.error(err);
  }

  res.status(statusCode).json({
    // Unexpected 5xx messages may reveal internals, so production hides them.
    // Errors made with httpError (e.g. 503 "uploads not configured") are meant for the user.
    message: isServerError && !err.expose && env.nodeEnv === 'production' ? 'Internal server error' : err.message,
    ...(err.details && { errors: err.details }),
    ...(env.nodeEnv === 'development' && isServerError && { stack: err.stack }),
  });
}

module.exports = { notFound, errorHandler };
