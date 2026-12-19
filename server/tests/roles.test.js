const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const { authenticate, authorize } = require('../src/middleware/auth');
const { errorHandler } = require('../src/middleware/errorHandler');
const db = require('./helpers/db');

// Registers a user, sets their role directly in the database, and returns a token.
async function createUser(role, email = `${role}@example.com`) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: `${role} user`, email, password: 'secret123' });
  await User.updateOne({ email }, { role });
  return { token: res.body.token, id: res.body.user.id };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.close);

describe('authorize middleware', () => {
  const testApp = express();
  testApp.get('/reviewers', authenticate, authorize('reviewer', 'admin'), (req, res) =>
    res.json({ ok: true })
  );
  testApp.get('/no-auth', authorize('admin'), (req, res) => res.json({ ok: true }));
  testApp.use(errorHandler);

  it.each([
    ['reviewer', 200],
    ['admin', 200],
    ['contributor', 403],
  ])('%s gets %i on a reviewer/admin route', async (role, status) => {
    const { token } = await createUser(role);
    const res = await request(testApp).get('/reviewers').set(auth(token));

    expect(res.status).toBe(status);
  });

  it('returns 401 if used without authenticate', async () => {
    const res = await request(testApp).get('/no-auth');
    expect(res.status).toBe(401);
  });
});

describe('Admin-only /api/users', () => {
  it('lets an admin list users without password hashes', async () => {
    const admin = await createUser('admin');
    await createUser('contributor');

    const res = await request(app).get('/api/users').set(auth(admin.token));

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(2);
    res.body.users.forEach((user) => expect(user).not.toHaveProperty('passwordHash'));
  });

  it.each(['contributor', 'reviewer'])('forbids a %s from listing users', async (role) => {
    const { token } = await createUser(role);
    const res = await request(app).get('/api/users').set(auth(token));

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('You do not have permission to perform this action');
  });

  it('requires authentication', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });

  it('lets an admin change a role, which applies to existing tokens immediately', async () => {
    const admin = await createUser('admin');
    const user = await createUser('contributor');

    const res = await request(app)
      .patch(`/api/users/${user.id}/role`)
      .set(auth(admin.token))
      .send({ role: 'reviewer' });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('reviewer');

    const meRes = await request(app).get('/api/auth/me').set(auth(user.token));
    expect(meRes.body.user.role).toBe('reviewer');
  });

  it('forbids a contributor from promoting themselves', async () => {
    const user = await createUser('contributor');
    const res = await request(app)
      .patch(`/api/users/${user.id}/role`)
      .set(auth(user.token))
      .send({ role: 'admin' });

    expect(res.status).toBe(403);
    expect((await User.findById(user.id)).role).toBe('contributor');
  });

  it('rejects invalid roles, unknown users and self role changes', async () => {
    const admin = await createUser('admin');
    const user = await createUser('contributor');
    const patch = (id, role) =>
      request(app).patch(`/api/users/${id}/role`).set(auth(admin.token)).send({ role });

    expect((await patch(user.id, 'superuser')).status).toBe(400);
    expect((await patch('64b000000000000000000000', 'reviewer')).status).toBe(404);
    expect((await patch('not-an-id', 'reviewer')).status).toBe(404);

    const self = await patch(admin.id, 'contributor');
    expect(self.status).toBe(400);
    expect(self.body.message).toBe('You cannot change your own role');
  });
});
