const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Anything that is not a string (numbers, objects, arrays) is treated as empty.
const asString = (value) => (typeof value === 'string' ? value : '');

function validateEmail(email) {
  if (!email) return 'Email is required';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return 'Enter a valid email address';
  return null;
}

function validateNewPassword(password) {
  if (!password) return 'Password is required';
  if (password.length < 8) return 'Password must be at least 8 characters';
  // bcrypt ignores everything after 72 bytes, so longer passwords are rejected.
  if (Buffer.byteLength(password) > 72) return 'Password must be at most 72 bytes';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number';
  }
  return null;
}

// Each validator returns cleaned data plus an `errors` object keyed by field.
// Only the fields listed here are read, so a `role` in the body is ignored.
function validateRegister(body = {}) {
  const data = {
    name: asString(body.name).trim(),
    email: asString(body.email).trim().toLowerCase(),
    password: asString(body.password),
  };

  const errors = {};
  if (data.name.length < 2 || data.name.length > 50) {
    errors.name = 'Name must be between 2 and 50 characters';
  }
  const emailError = validateEmail(data.email);
  if (emailError) errors.email = emailError;
  const passwordError = validateNewPassword(data.password);
  if (passwordError) errors.password = passwordError;

  return { data, errors };
}

function validateLogin(body = {}) {
  const data = {
    email: asString(body.email).trim().toLowerCase(),
    password: asString(body.password),
  };

  const errors = {};
  const emailError = validateEmail(data.email);
  if (emailError) errors.email = emailError;
  if (!data.password) errors.password = 'Password is required';

  return { data, errors };
}

module.exports = { validateRegister, validateLogin };
