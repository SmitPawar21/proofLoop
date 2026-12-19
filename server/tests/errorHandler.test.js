const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const httpError = require('../src/utils/httpError');
const { notFound, errorHandler } = require('../src/middleware/errorHandler');

// A small app that reuses the real middleware with routes that fail on purpose.
function buildFailingApp() {
  const testApp = express();
  testApp.use(express.json());

  testApp.get('/sync-error', () => {
    throw new Error('Something broke');
  });
  testApp.get('/async-error', async () => {
    throw new Error('Async failure');
  });
  testApp.get('/bad-request', (req, res, next) => {
    const error = new Error('Invalid input');
    error.statusCode = 400;
    next(error);
  });
  testApp.get('/unavailable', () => {
    throw httpError(503, 'File uploads are not configured on the server. Submit a link instead');
  });
  testApp.post('/echo', (req, res) => res.json(req.body));

  testApp.use(notFound);
  testApp.use(errorHandler);
  return testApp;
}

describe('Error handling', () => {
  const failingApp = buildFailingApp();

  it('returns JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Route not found: GET /api/does-not-exist');
  });

  it('returns 500 for thrown errors', async () => {
    const res = await request(failingApp).get('/sync-error');

    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Something broke');
  });

  it('catches errors from async handlers', async () => {
    const res = await request(failingApp).get('/async-error');

    expect(res.status).toBe(500);
    expect(res.body.message).toBe('Async failure');
  });

  it('keeps the status code set on the error', async () => {
    const res = await request(failingApp).get('/bad-request');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid input');
  });

  it('returns 400 for malformed JSON bodies', async () => {
    const res = await request(failingApp)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('message');
  });

  it('does not leak stack traces outside development', async () => {
    const res = await request(failingApp).get('/sync-error');

    expect(res.body.stack).toBeUndefined();
  });

  describe('in production', () => {
    const original = env.nodeEnv;
    beforeAll(() => { env.nodeEnv = 'production'; });
    afterAll(() => { env.nodeEnv = original; });

    it('hides the message of unexpected server errors', async () => {
      const res = await request(failingApp).get('/sync-error');

      expect(res.status).toBe(500);
      expect(res.body.message).toBe('Internal server error');
      expect(res.body.stack).toBeUndefined();
    });

    // Regression: the 503/502 upload messages were replaced by "Internal server error" in production.
    it('keeps messages written for the user on 5xx errors made with httpError', async () => {
      const res = await request(failingApp).get('/unavailable');

      expect(res.status).toBe(503);
      expect(res.body.message).toBe('File uploads are not configured on the server. Submit a link instead');
      expect(res.body.stack).toBeUndefined();
    });
  });
});
