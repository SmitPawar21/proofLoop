// Creates an Error the central error handler turns into a JSON response.
// `details` is optional, e.g. per-field validation messages.
function httpError(statusCode, message, details) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) error.details = details;
  return error;
}

module.exports = httpError;
