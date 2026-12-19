const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/User');

// Registers a user through the API, sets their role in the database and returns a token.
async function createUser(role, email = `${role}@example.com`) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: `${role} user`, email, password: 'secret123' });
  await User.updateOne({ email }, { role });
  return { token: res.body.token, id: res.body.user.id };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, auth };
