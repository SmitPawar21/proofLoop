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
    message: isServerError && env.nodeEnv === 'production' ? 'Internal server error' : err.message,
    ...(err.details && { errors: err.details }),
    ...(env.nodeEnv === 'development' && isServerError && { stack: err.stack }),
  });
}

module.exports = { notFound, errorHandler };
