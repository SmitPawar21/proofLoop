const httpError = require('../utils/httpError');

// Slows down password guessing: after MAX_FAILURES failed logins for the same
// email from the same IP within WINDOW_MS, further attempts get a 429 until the
// window ends. A successful login clears the count.
//
// Counts live in memory, so they reset when the server restarts and aren't
// shared between instances. That's enough for a single server; a multi-instance
// deployment would need a shared store such as Redis.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

const failures = new Map(); // key -> { count, resetAt }

const keyFor = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${req.ip}|${email}`;
};

function current(key, now = Date.now()) {
  const entry = failures.get(key);
  if (entry && entry.resetAt <= now) {
    failures.delete(key);
    return null;
  }
  return entry;
}

// Use before the login handler.
function limitLogins(req, res, next) {
  const entry = current(keyFor(req));
  if (entry && entry.count >= MAX_FAILURES) {
    const minutes = Math.ceil((entry.resetAt - Date.now()) / 60000);
    res.set('Retry-After', String(Math.ceil((entry.resetAt - Date.now()) / 1000)));
    throw httpError(429, `Too many failed login attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}`);
  }
  next();
}

function recordFailure(req) {
  const key = keyFor(req);
  const now = Date.now();
  const entry = current(key, now) || { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  failures.set(key, entry);

  // Drop expired entries now and then so the map can't grow without bound.
  if (failures.size > 10000) {
    for (const [k, value] of failures) if (value.resetAt <= now) failures.delete(k);
  }
}

function clearFailures(req) {
  failures.delete(keyFor(req));
}

module.exports = { limitLogins, recordFailure, clearFailures, MAX_FAILURES, WINDOW_MS, _reset: () => failures.clear() };
