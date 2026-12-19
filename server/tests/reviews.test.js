const request = require('supertest');
const app = require('../src/app');
const Task = require('../src/models/Task');
const Submission = require('../src/models/Submission');
const db = require('./helpers/db');
const { createUser, auth } = require('./helpers/users');

jest.mock('../src/services/cloudinary');

let admin;
let contributor;
let otherContributor;
let reviewer;
let reviewer2;
let taskId;

const submit = (url = 'https://example.com/v1', token = contributor.token) =>
  request(app).post(`/api/tasks/${taskId}/submissions`).set(auth(token)).send({ type: 'url', url, description: 'Deployed' });

const approve = (id, token = reviewer.token, body = {}) =>
  request(app).post(`/api/submissions/${id}/approve`).set(auth(token)).send(body);

const reject = (id, reason = 'The screenshot does not show the footer', token = reviewer.token) =>
  request(app).post(`/api/submissions/${id}/reject`).set(auth(token)).send({ reason });

const taskStatus = async () => (await Task.findById(taskId)).status;

async function submitPending() {
  const res = await submit();
  expect(res.status).toBe(201);
  return res.body.submission.id;
}

beforeAll(db.connect);
beforeEach(async () => {
  admin = await createUser('admin');
  contributor = await createUser('contributor');
  otherContributor = await createUser('contributor', 'other@example.com');
  reviewer = await createUser('reviewer');
  reviewer2 = await createUser('reviewer', 'reviewer2@example.com');
  const task = await Task.create({
    title: 'Ship the landing page',
    description: 'Build and deploy it',
    assignedTo: contributor.id,
    createdBy: admin.id,
    deadline: new Date(Date.now() + 7 * 24 * 3600 * 1000),
  });
  taskId = task.id;
});
afterEach(async () => {
  jest.restoreAllMocks();
  await db.clear();
});
afterAll(db.close);

describe('Approving', () => {
  it('approves a pending submission, records the review and completes the task', async () => {
    const id = await submitPending();
    const before = Date.now();

    const res = await approve(id);

    expect(res.status).toBe(200);
    expect(res.body.submission).toMatchObject({
      status: 'Approved',
      review: { decision: 'Approved', reason: '', reviewer: { id: reviewer.id, name: 'reviewer user' } },
    });
    expect(new Date(res.body.submission.review.reviewedAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(await taskStatus()).toBe('Completed');
  });

  it('stores an optional approval comment', async () => {
    const id = await submitPending();
    const res = await approve(id, reviewer.token, { reason: '  Looks great  ' });

    expect(res.body.submission.review.reason).toBe('Looks great');
  });
});

describe('Rejecting', () => {
  it('rejects with a reason, records the review and keeps the task in progress', async () => {
    const id = await submitPending();

    const res = await reject(id);

    expect(res.status).toBe(200);
    expect(res.body.submission).toMatchObject({
      status: 'Rejected',
      review: {
        decision: 'Rejected',
        reason: 'The screenshot does not show the footer',
        reviewer: { id: reviewer.id },
        reviewedAt: expect.any(String),
      },
    });
    expect(await taskStatus()).toBe('In Progress');
  });

  it.each([
    [undefined, 'A reason is required to reject a submission'],
    ['', 'A reason is required to reject a submission'],
    ['          ', 'A reason is required to reject a submission'],
    ['too short', 'Explain the rejection in at least 10 characters'],
    ['x'.repeat(1001), 'Reason must be at most 1000 characters'],
    [{ text: 'not a string at all' }, 'A reason is required to reject a submission'],
  ])('refuses a rejection with reason %p', async (reason, message) => {
    const id = await submitPending();

    const res = await request(app).post(`/api/submissions/${id}/reject`).set(auth(reviewer.token)).send({ reason });

    expect(res.status).toBe(400);
    expect(res.body.errors.reason).toBe(message);
    const stored = await Submission.findById(id);
    expect(stored.status).toBe('Pending Review');
    expect(stored.review?.decision).toBeUndefined();
  });
});

describe('Who can review', () => {
  it.each([
    ['an admin', () => admin.token, 403],
    ['the contributor who submitted', () => contributor.token, 403],
    ['another contributor', () => otherContributor.token, 403],
  ])('forbids %s', async (label, getToken, status) => {
    const id = await submitPending();

    expect((await approve(id, getToken())).status).toBe(status);
    expect((await reject(id, 'Not good enough at all', getToken())).status).toBe(status);
    expect((await Submission.findById(id)).status).toBe('Pending Review');
    expect(await taskStatus()).toBe('In Progress');
  });

  it('requires authentication', async () => {
    const id = await submitPending();
    expect((await request(app).post(`/api/submissions/${id}/approve`)).status).toBe(401);
  });

  it('returns 404 for unknown and malformed ids', async () => {
    expect((await approve('64b000000000000000000000')).status).toBe(404);
    expect((await reject('nope')).status).toBe(404);
  });

  it('has no generic status endpoint', async () => {
    const id = await submitPending();
    const res = await request(app).patch(`/api/submissions/${id}`).set(auth(reviewer.token)).send({ status: 'Approved' });

    expect(res.status).toBe(404);
    expect((await Submission.findById(id)).status).toBe('Pending Review');
  });
});

describe('Duplicate and repeated reviews', () => {
  it('refuses to approve twice', async () => {
    const id = await submitPending();
    await approve(id);

    const res = await approve(id, reviewer2.token);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('This submission has already been approved');
    const stored = await Submission.findById(id);
    expect(stored.review.reviewer.toString()).toBe(reviewer.id);
  });

  it('refuses to reject an approved submission', async () => {
    const id = await submitPending();
    await approve(id);

    const res = await reject(id);

    expect(res.status).toBe(409);
    expect(await taskStatus()).toBe('Completed');
  });

  it('refuses to review a rejected submission again', async () => {
    const id = await submitPending();
    await reject(id);

    const again = await reject(id, 'Changed my mind about this one');
    const flip = await approve(id);

    expect(again.status).toBe(409);
    expect(flip.status).toBe(409);
    expect(flip.body.message).toBe('This submission has already been rejected');
    expect((await Submission.findById(id)).review.reason).toBe('The screenshot does not show the footer');
    expect(await taskStatus()).toBe('In Progress');
  });
});

describe('Concurrent reviews', () => {
  it('lets exactly one of several simultaneous approvals win', async () => {
    const id = await submitPending();

    const results = await Promise.all([
      approve(id, reviewer.token),
      approve(id, reviewer2.token),
      approve(id, reviewer.token),
      approve(id, reviewer2.token),
    ]);

    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409]);
    const winner = results.find((res) => res.status === 200).body.submission.review.reviewer.id;
    expect((await Submission.findById(id)).review.reviewer.toString()).toBe(winner);
  });

  it('keeps task and submission consistent when approve and reject race', async () => {
    const id = await submitPending();

    const results = await Promise.all([approve(id, reviewer.token), reject(id, 'Missing the mobile layout', reviewer2.token)]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    const stored = await Submission.findById(id);
    expect(stored.status).toBe(stored.review.decision);
    expect(await taskStatus()).toBe(stored.status === 'Approved' ? 'Completed' : 'In Progress');
  });

  it('rolls the approval back if the task cannot be completed', async () => {
    const id = await submitPending();
    jest.spyOn(Task, 'updateOne').mockRejectedValueOnce(new Error('write conflict'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await approve(id);

    expect(res.status).toBe(500);
    const stored = await Submission.findById(id);
    expect(stored.status).toBe('Pending Review');
    expect(stored.review?.decision).toBeUndefined();
    expect(await taskStatus()).toBe('In Progress');

    // Nothing is stuck: the review can simply be retried.
    jest.restoreAllMocks();
    expect((await approve(id)).status).toBe(200);
    expect(await taskStatus()).toBe('Completed');
  });
});

describe('Resubmission and task status', () => {
  it('follows the whole lifecycle: submit, reject, resubmit, approve', async () => {
    expect(await taskStatus()).toBe('Assigned');

    const v1 = await submitPending();
    expect(await taskStatus()).toBe('In Progress');

    await reject(v1);
    expect(await taskStatus()).toBe('In Progress');

    const resubmitted = await submit('https://example.com/v2');
    expect(resubmitted.status).toBe(201);
    expect(resubmitted.body.submission).toMatchObject({ version: 2, status: 'Pending Review' });
    expect(resubmitted.body.submission.review).toBeUndefined();

    const v2 = resubmitted.body.submission.id;
    expect((await approve(v2, reviewer2.token)).status).toBe(200);
    expect(await taskStatus()).toBe('Completed');

    // The rejected version keeps its own decision.
    const history = await request(app).get(`/api/tasks/${taskId}/submissions`).set(auth(contributor.token));
    expect(history.body.submissions.map((s) => [s.version, s.status, s.review.decision, s.review.reviewer.name])).toEqual([
      [2, 'Approved', 'Approved', 'reviewer user'],
      [1, 'Rejected', 'Rejected', 'reviewer user'],
    ]);
    expect(history.body.submissions[1].review.reason).toBe('The screenshot does not show the footer');
  });

  it('blocks resubmission and task edits after approval', async () => {
    const id = await submitPending();
    await approve(id);

    expect((await submit('https://example.com/v2')).status).toBe(409);
    const edit = await request(app).patch(`/api/tasks/${taskId}`).set(auth(admin.token)).send({ title: 'Changed' });
    expect(edit.status).toBe(409);
    expect(edit.body.message).toBe('Completed tasks cannot be edited: their evidence has been approved');
  });

  it('blocks reassigning a task while its evidence awaits review', async () => {
    await submitPending();
    const reassign = () =>
      request(app).patch(`/api/tasks/${taskId}`).set(auth(admin.token)).send({ assignedTo: otherContributor.id });

    const blocked = await reassign();
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toBe('This task has evidence awaiting review. Reassign it after the review');

    // Other edits are still fine.
    const rename = await request(app).patch(`/api/tasks/${taskId}`).set(auth(admin.token)).send({ title: 'Renamed' });
    expect(rename.status).toBe(200);

    await reject((await Submission.findOne()).id);
    expect((await reassign()).status).toBe(200);
  });
});

describe('Review queue and history', () => {
  async function makeTaskWithSubmission(title, contributorUser) {
    const task = await Task.create({
      title,
      description: 'x',
      assignedTo: contributorUser.id,
      createdBy: admin.id,
      deadline: new Date(Date.now() + 864e5),
    });
    const res = await request(app)
      .post(`/api/tasks/${task.id}/submissions`)
      .set(auth(contributorUser.token))
      .send({ type: 'url', url: `https://example.com/${encodeURIComponent(title)}` });
    return res.body.submission.id;
  }

  it('lists pending submissions oldest first, with task and submitter', async () => {
    const first = await submitPending();
    const second = await makeTaskWithSubmission('Second task', otherContributor);
    const decided = await makeTaskWithSubmission('Already decided', otherContributor);
    await approve(decided);

    const res = await request(app).get('/api/reviews/queue').set(auth(reviewer.token));

    expect(res.status).toBe(200);
    expect(res.body.submissions.map((s) => s.id)).toEqual([first, second]);
    expect(res.body.submissions[0]).toMatchObject({
      status: 'Pending Review',
      task: { title: 'Ship the landing page' },
      submittedBy: { name: 'contributor user' },
    });
  });

  it('lists decisions newest first, filterable by decision', async () => {
    const a = await submitPending();
    const b = await makeTaskWithSubmission('Second task', otherContributor);
    await reject(a);
    await approve(b, reviewer2.token);

    const all = await request(app).get('/api/reviews/history').set(auth(reviewer.token));
    expect(all.body.submissions.map((s) => [s.id, s.review.decision, s.review.reviewer.email])).toEqual([
      [b, 'Approved', 'reviewer2@example.com'],
      [a, 'Rejected', 'reviewer@example.com'],
    ]);

    const rejected = await request(app).get('/api/reviews/history?decision=Rejected').set(auth(reviewer.token));
    expect(rejected.body.submissions.map((s) => s.id)).toEqual([a]);

    const invalid = await request(app).get('/api/reviews/history?decision=Pending').set(auth(reviewer.token));
    expect(invalid.status).toBe(400);
  });

  it('lets admins read the queue but not contributors', async () => {
    await submitPending();
    expect((await request(app).get('/api/reviews/queue').set(auth(admin.token))).status).toBe(200);
    expect((await request(app).get('/api/reviews/queue').set(auth(contributor.token))).status).toBe(403);
    expect((await request(app).get('/api/reviews/history').set(auth(contributor.token))).status).toBe(403);
  });

  it('shows the contributor the decision and reason on their submission', async () => {
    const id = await submitPending();
    await reject(id);

    const res = await request(app).get(`/api/submissions/${id}`).set(auth(contributor.token));

    expect(res.body.submission.review).toMatchObject({
      decision: 'Rejected',
      reason: 'The screenshot does not show the footer',
      reviewer: { name: 'reviewer user' },
    });
  });
});
