// Hostile and malformed input across the API. None of these may crash the
// server (500), leak data, or let a user reach something they shouldn't.
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const Task = require('../src/models/Task');
const User = require('../src/models/User');
const db = require('./helpers/db');
const { createUser, auth } = require('./helpers/users');

jest.mock('../src/services/cloudinary');

const DAY = 24 * 60 * 60 * 1000;
let admin;
let cam;
let dee;
let rui;
let task;

beforeAll(db.connect);
beforeEach(async () => {
  admin = await createUser('admin');
  cam = await createUser('contributor', 'cam@example.com');
  dee = await createUser('contributor', 'dee@example.com');
  rui = await createUser('reviewer', 'rui@example.com');
  task = (
    await request(app)
      .post('/api/tasks')
      .set(auth(admin.token))
      .send({ title: 'T', description: 'D', assignedTo: cam.id, deadline: new Date(Date.now() + 5 * DAY).toISOString() })
  ).body.task;
});
afterEach(async () => {
  require('../src/middleware/loginLimiter')._reset();
  await db.clear();
});
afterAll(db.close);

describe('NoSQL injection and wrong types', () => {
  it('rejects operator objects in login and register', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(login.status).toBe(400);
    expect(login.body.token).toBeUndefined();

    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: { $gt: '' }, email: { $regex: '.*' }, password: ['secret123'] });
    expect(register.status).toBe(400);
  });

  // Express 5's query parser never builds operator objects, and non-string
  // values are treated as "no filter", so these are ignored rather than applied.
  it.each([
    ['status operator', '?status[$ne]=Completed'],
    ['nested search operator', '?search[$regex]=.*'],
    ['repeated status', '?status=Assigned&status=Completed'],
    ['repeated search', '?search=a&search=b'],
  ])('ignores a %s in task filters', async (label, query) => {
    const res = await request(app).get(`/api/tasks${query}`).set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.tasks.map((t) => t.id)).toEqual([task.id]); // same as no filter

    // And a contributor still only ever sees their own tasks.
    const other = await request(app).get(`/api/tasks${query}`).set(auth(dee.token));
    expect(other.status).toBe(200);
    expect(other.body.tasks).toEqual([]);
  });

  it('refuses an unknown filter value', async () => {
    const res = await request(app).get('/api/tasks?priority=Urgent').set(auth(admin.token));
    expect(res.status).toBe(400);
  });

  it('treats regex characters in search as plain text', async () => {
    for (const search of ['(.*', '[', '\\', '.*.*.*.*.*.*.*.*!']) {
      const res = await request(app).get('/api/tasks').query({ search }).set(auth(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.tasks).toEqual([]);
    }
  });

  it('still limits a contributor to their own tasks whatever the filters say', async () => {
    const res = await request(app).get('/api/tasks?search=T').set(auth(dee.token));
    expect(res.status).toBe(200);
    expect(res.body.tasks).toEqual([]);
  });

  it('rejects operator objects and arrays in task and role bodies', async () => {
    const create = await request(app)
      .post('/api/tasks')
      .set(auth(admin.token))
      .send({ title: 'X', description: 'Y', assignedTo: { $ne: null }, deadline: new Date(Date.now() + DAY).toISOString() });
    expect(create.status).toBe(400);
    expect(create.body.errors.assignedTo).toBeDefined();

    const role = await request(app).patch(`/api/users/${cam.id}/role`).set(auth(admin.token)).send({ role: { $ne: 'x' } });
    expect(role.status).toBe(400);
    expect((await User.findById(cam.id)).role).toBe('contributor');

    const reason = await request(app)
      .post(`/api/submissions/${'a'.repeat(24)}/reject`)
      .set(auth(rui.token))
      .send({ reason: { $ne: '' } });
    expect([400, 404]).toContain(reason.status);
  });

  it('refuses a decision filter that is not a plain value', async () => {
    const res = await request(app).get('/api/reviews/history?decision[$ne]=Approved').set(auth(rui.token));
    expect([200, 400]).toContain(res.status);
    if (res.status === 200) expect(res.body.submissions).toEqual([]);
  });
});

describe('Malformed IDs', () => {
  it.each([
    ['GET', '/api/tasks/not-an-id'],
    ['GET', '/api/tasks/123'],
    ['PATCH', '/api/tasks/not-an-id'],
    ['DELETE', '/api/tasks/%24ne'],
    ['GET', '/api/tasks/not-an-id/activity'],
    ['GET', '/api/tasks/not-an-id/submissions'],
    ['GET', '/api/submissions/not-an-id'],
    ['POST', '/api/submissions/not-an-id/approve'],
    ['PATCH', '/api/users/not-an-id/role'],
    ['PATCH', '/api/notifications/not-an-id/read'],
  ])('%s %s answers 404 or 400, never 500', async (method, path) => {
    const token = path.includes('approve') ? rui.token : admin.token;
    const res = await request(app)[method.toLowerCase()](path).set(auth(token)).send({ title: 'x', role: 'reviewer' });
    expect([400, 404]).toContain(res.status);
  });
});

describe('Malformed requests', () => {
  it('answers 400 to broken JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@b.c", "password": ');
    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(expect.any(String));
    expect(res.body.stack).toBeUndefined();
  });

  it('answers 413 to a body over 1 MB', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@b.c', password: 'x'.repeat(1.1 * 1024 * 1024) });
    expect(res.status).toBe(413);
  });
});

describe('Tokens', () => {
  it('refuses an unsigned token, a token signed with another secret and a malformed header', async () => {
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: admin.id })).toString('base64url')}.`;
    const forged = jwt.sign({ sub: admin.id }, 'some-other-secret-that-is-long-enough-123');
    const wrongAlg = jwt.sign({ sub: admin.id }, env.jwtSecret, { algorithm: 'HS512' });

    for (const header of [`Bearer ${none}`, `Bearer ${forged}`, `Bearer ${wrongAlg}`, admin.token, `Basic ${admin.token}`]) {
      const res = await request(app).get('/api/auth/me').set('Authorization', header);
      expect(res.status).toBe(401);
    }
  });

  it('refuses a valid token whose subject is not a real user id', async () => {
    const token = jwt.sign({ sub: { $ne: null } }, env.jwtSecret, { algorithm: 'HS256' });
    expect((await request(app).get('/api/auth/me').set(auth(token))).status).toBe(401);
  });
});

describe('Sensitive data', () => {
  it('never returns a password hash from any endpoint that returns users', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'cam@example.com', password: 'secret123' });
    const responses = [
      login,
      await request(app).get('/api/auth/me').set(auth(cam.token)),
      await request(app).get('/api/users').set(auth(admin.token)),
      await request(app).get(`/api/tasks/${task.id}`).set(auth(admin.token)),
      await request(app).get(`/api/tasks/${task.id}/activity`).set(auth(admin.token)),
      await request(app).get('/api/activity').set(auth(admin.token)),
    ];
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    }
  });

  it('does not reveal which emails are registered', async () => {
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' });
    const wrong = await request(app).post('/api/auth/login').send({ email: 'cam@example.com', password: 'wrong-pass1' });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('does not reveal another contributor\'s task through any task route', async () => {
    for (const path of [`/api/tasks/${task.id}`, `/api/tasks/${task.id}/submissions`, `/api/tasks/${task.id}/activity`]) {
      const res = await request(app).get(path).set(auth(dee.token));
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('"T"');
    }
    expect((await Task.findById(task.id)).title).toBe('T');
  });
});

describe('Login attempt limit', () => {
  const limiter = require('../src/middleware/loginLimiter');
  const attempt = (email, password = 'wrong-pass1') => request(app).post('/api/auth/login').send({ email, password });

  afterEach(() => limiter._reset());

  it(`blocks an email after ${limiter.MAX_FAILURES} failed attempts, even with the right password`, async () => {
    for (let i = 0; i < limiter.MAX_FAILURES; i++) expect((await attempt('cam@example.com')).status).toBe(401);

    const blocked = await attempt('cam@example.com', 'secret123');
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Too many failed login attempts. Try again in 15 minutes/);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    // Other accounts are not affected.
    expect((await attempt('dee@example.com', 'secret123')).status).toBe(200);
  });

  it('counts unknown emails too, and matches emails case-insensitively', async () => {
    for (let i = 0; i < limiter.MAX_FAILURES; i++) await attempt('Nobody@Example.com');
    expect((await attempt('nobody@example.com')).status).toBe(429);
  });

  it('clears the count after a successful login', async () => {
    for (let i = 0; i < limiter.MAX_FAILURES - 1; i++) await attempt('cam@example.com');
    expect((await attempt('cam@example.com', 'secret123')).status).toBe(200);
    expect((await attempt('cam@example.com')).status).toBe(401); // counting starts again
  });

  it('lets the user in again once the window has passed', async () => {
    for (let i = 0; i < limiter.MAX_FAILURES; i++) await attempt('cam@example.com');
    const realNow = Date.now;
    Date.now = () => realNow() + limiter.WINDOW_MS + 1000;
    try {
      expect((await attempt('cam@example.com', 'secret123')).status).toBe(200);
    } finally {
      Date.now = realNow;
    }
  });
});

describe('Login timing', () => {
  it('runs a password comparison for unknown emails as well as known ones', async () => {
    const bcrypt = require('bcrypt');
    const compare = jest.spyOn(bcrypt, 'compare');
    try {
      await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' });
      await request(app).post('/api/auth/login').send({ email: 'cam@example.com', password: 'wrong-pass1' });
      expect(compare).toHaveBeenCalledTimes(2);
    } finally {
      compare.mockRestore();
      require('../src/middleware/loginLimiter')._reset();
    }
  });
});

describe('Response headers', () => {
  it('does not advertise the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
