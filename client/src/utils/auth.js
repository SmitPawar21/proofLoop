// Client-side checks mirror the server's rules so users get instant feedback.
// The server validates again; these are only for convenience.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_HOME = {
  admin: '/admin',
  reviewer: '/reviewer',
  contributor: '/contributor',
};

export function getHomePath(role) {
  return ROLE_HOME[role] || '/';
}

function validateEmail(email) {
  if (!email.trim()) return 'Email is required';
  if (!EMAIL_PATTERN.test(email.trim())) return 'Enter a valid email address';
  return null;
}

export function validateLogin({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'Password is required';
  return errors;
}

export function validateRegister({ name, email, password, confirmPassword }) {
  const errors = {};
  const trimmedName = name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 50) {
    errors.name = 'Name must be between 2 and 50 characters';
  }

  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;

  if (!password) errors.password = 'Password is required';
  else if (password.length < 8) errors.password = 'Password must be at least 8 characters';
  else if (new TextEncoder().encode(password).length > 72) errors.password = 'Password must be at most 72 bytes';
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    errors.password = 'Password must contain at least one letter and one number';
  }

  if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match';
  return errors;
}
