const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User');
const db = require('./helpers/db');

const SECRET = process.env.JWT_SECRET;
const validUser = { name: 'Asha Rao', email: 'asha@example.com', password: 'secret123' };

const register = (body) => request(app).post('/api/auth/register').send(body);
const login = (body) => request(app).post('/api/auth/login').send(body);
const me = (token) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.close);

describe('POST /api/auth/register', () => {
  it('creates a contributor and returns a token without the password hash', async () => {
    const res = await register(validUser);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com', role: 'contributor' });
    expect(res.body.user.id).toEqual(expect.any(String));
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');
  });

  it('stores a bcrypt hash, not the plain password', async () => {
    await register(validUser);
    const stored = await User.findOne({ email: validUser.email }).select('+passwordHash');

    expect(stored.passwordHash).not.toBe(validUser.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('normalises the email to lowercase', async () => {
    const res = await register({ ...validUser, email: '  Asha@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('asha@example.com');
  });

  it('ignores a role sent by the client', async () => {
    const res = await register({ ...validUser, role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('contributor');
  });

  it('rejects a duplicate email with 409', async () => {
    await register(validUser);
    const res = await register({ ...validUser, name: 'Someone Else', email: 'ASHA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('An account with this email already exists');
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    ['not-an-email', 'email', 'Enter a valid email address'],
    ['', 'email', 'Email is required'],
  ])('rejects invalid email %p', async (email, field, message) => {
    const res = await register({ ...validUser, email });

    expect(res.status).toBe(400);
    expect(res.body.errors[field]).toBe(message);
  });

  it.each([
    ['short1', 'Password must be at least 8 characters'],
    ['onlyletters', 'Password must contain at least one letter and one number'],
    ['12345678', 'Password must contain at least one letter and one number'],
    ['a1'.repeat(37), 'Password must be at most 72 bytes'],
  ])('rejects weak password %p', async (password, message) => {
    const res = await register({ ...validUser, password });

    expect(res.status).toBe(400);
    expect(res.body.errors.password).toBe(message);
  });

  it('rejects non-string fields and missing body', async () => {
    const res = await register({ name: ['x'], email: { $gt: '' }, password: 12345678 });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'name', 'password']);

    const empty = await request(app).post('/api/auth/register');
    expect(empty.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => register(validUser));

  it('returns a token for correct credentials', async () => {
    const res = await login({ email: 'ASHA@example.com', password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(validUser.email);
    expect(res.body.user).not.toHaveProperty('passwordHash');

    const payload = jwt.verify(res.body.token, SECRET);
    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.exp).toBeGreaterThan(payload.iat);
  });

  it('rejects an incorrect password with 401', async () => {
    const res = await login({ email: validUser.email, password: 'wrongpass1' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
    expect(res.body).not.toHaveProperty('token');
  });

  it('gives the same error for an unknown email', async () => {
    const res = await login({ email: 'nobody@example.com', password: validUser.password });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('validates the input', async () => {
    const res = await login({ email: 'bad', password: '' });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({
      email: 'Enter a valid email address',
      password: 'Password is required',
    });
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { body } = await register(validUser);
    const res = await me(body.token);

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: validUser.email, role: 'contributor' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('rejects a request without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });

  it('rejects a malformed token', async () => {
    const res = await me('not.a.jwt');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  it('rejects a token signed with a different secret', async () => {
    const { body } = await register(validUser);
    const forged = jwt.sign({ sub: body.user.id }, 'some-other-secret-of-sufficient-length');

    const res = await me(forged);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  it('rejects an unsigned (alg: none) token', async () => {
    const { body } = await register(validUser);
    const unsigned = jwt.sign({ sub: body.user.id }, null, { algorithm: 'none' });

    const res = await me(unsigned);
    expect(res.status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const { body } = await register(validUser);
    const expired = jwt.sign(
      { sub: body.user.id, exp: Math.floor(Date.now() / 1000) - 60 },
      SECRET
    );

    const res = await me(expired);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Session expired. Please log in again');
  });

  it('rejects a valid token for a deleted user', async () => {
    const { body } = await register(validUser);
    await User.deleteMany({});

    const res = await me(body.token);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('User no longer exists');
  });
});
