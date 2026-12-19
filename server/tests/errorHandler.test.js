const express = require('express');
const request = require('supertest');
const app = require('../src/app');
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
});
