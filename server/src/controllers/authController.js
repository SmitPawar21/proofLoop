const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const httpError = require('../utils/httpError');
const { validateRegister, validateLogin } = require('../validators/authValidators');
const { recordFailure, clearFailures } = require('../middleware/loginLimiter');

const hasErrors = (errors) => Object.keys(errors).length > 0;

// A hash with the same cost as real ones. Comparing against it when the email is
// unknown makes that answer take as long as a wrong password, so response times
// don't reveal which emails are registered.
let dummyHash;
const getDummyHash = async () => (dummyHash ??= await bcrypt.hash('not-a-real-password', env.bcryptRounds));

// The token only identifies the user. Their role is read from the database
// on every request, so role changes take effect immediately.
function signToken(user) {
  return jwt.sign({ sub: user.id }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

async function register(req, res) {
  const { data, errors } = validateRegister(req.body);
  if (hasErrors(errors)) throw httpError(400, 'Validation failed', errors);

  const duplicate = httpError(409, 'An account with this email already exists', {
    email: 'An account with this email already exists',
  });

  if (await User.exists({ email: data.email })) throw duplicate;

  const passwordHash = await bcrypt.hash(data.password, env.bcryptRounds);

  let user;
  try {
    // Public sign-ups are always contributors. Only an admin can change roles.
    user = await User.create({ name: data.name, email: data.email, passwordHash, role: 'contributor' });
  } catch (err) {
    // Two simultaneous sign-ups can both pass the check above; the unique index catches the second.
    if (err.code === 11000) throw duplicate;
    throw err;
  }

  res.status(201).json({ token: signToken(user), user });
}

async function login(req, res) {
  const { data, errors } = validateLogin(req.body);
  if (hasErrors(errors)) throw httpError(400, 'Validation failed', errors);

  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(data.password, user ? user.passwordHash : await getDummyHash());

  // Same message for unknown email and wrong password, so accounts can't be discovered.
  if (!user || !passwordMatches) {
    recordFailure(req);
    throw httpError(401, 'Invalid email or password');
  }

  clearFailures(req);
  res.json({ token: signToken(user), user });
}

function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { register, login, me };
