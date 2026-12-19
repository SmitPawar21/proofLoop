const request = require('supertest');
const app = require('../src/app');
const Task = require('../src/models/Task');
const db = require('./helpers/db');
const { createUser, auth } = require('./helpers/users');

const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

let admin;
let contributor;
let otherContributor;
let reviewer;

const taskBody = (overrides = {}) => ({
  title: 'Write onboarding guide',
  description: 'Cover setup, tooling and first-week checklist.',
  assignedTo: contributor.id,
  priority: 'High',
  deadline: inDays(7),
  ...overrides,
});

const createTask = (overrides, token = admin.token) =>
  request(app).post('/api/tasks').set(auth(token)).send(taskBody(overrides));

const listTasks = (token, query = {}) => request(app).get('/api/tasks').query(query).set(auth(token));

beforeAll(db.connect);
beforeEach(async () => {
  admin = await createUser('admin');
  contributor = await createUser('contributor');
  otherContributor = await createUser('contributor', 'other@example.com');
  reviewer = await createUser('reviewer');
});
afterEach(db.clear);
afterAll(db.close);

describe('POST /api/tasks', () => {
  it('lets an admin create a task assigned to a contributor', async () => {
    const res = await createTask();

    expect(res.status).toBe(201);
    expect(res.body.task).toMatchObject({
      title: 'Write onboarding guide',
      priority: 'High',
      status: 'Assigned',
      assignedTo: { id: contributor.id, name: 'contributor user', role: 'contributor' },
      createdBy: { id: admin.id },
    });
    expect(res.body.task.createdAt).toEqual(expect.any(String));
    expect(res.body.task.updatedAt).toEqual(expect.any(String));
    expect(res.body.task.assignedTo).not.toHaveProperty('passwordHash');
  });

  it('defaults priority to Medium and ignores status/createdBy from the body', async () => {
    const res = await createTask({ priority: undefined, status: 'Completed', createdBy: reviewer.id });

    expect(res.status).toBe(201);
    expect(res.body.task.priority).toBe('Medium');
    expect(res.body.task.status).toBe('Assigned');
    expect(res.body.task.createdBy.id).toBe(admin.id);
  });

  it('reports every missing required field', async () => {
    const res = await request(app).post('/api/tasks').set(auth(admin.token)).send({});

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({
      title: 'Title is required',
      description: 'Description is required',
      deadline: 'Deadline is required',
      assignedTo: 'Choose a contributor',
    });
  });

  it.each([
    [{ title: 'x'.repeat(121) }, 'title', 'Title must be at most 120 characters'],
    [{ title: '   ' }, 'title', 'Title is required'],
    [{ description: 'x'.repeat(2001) }, 'description', 'Description must be at most 2000 characters'],
    [{ priority: 'Urgent' }, 'priority', 'Priority must be one of: Low, Medium, High'],
    [{ deadline: 'next friday' }, 'deadline', 'Deadline must be a valid date'],
    [{ deadline: inDays(-1) }, 'deadline', 'Deadline must be in the future'],
    [{ deadline: 1893456000000 }, 'deadline', 'Deadline must be a valid date'],
  ])('rejects invalid data %o', async (overrides, field, message) => {
    const res = await createTask(overrides);

    expect(res.status).toBe(400);
    expect(res.body.errors[field]).toBe(message);
    expect(await Task.countDocuments()).toBe(0);
  });

  it.each([
    ['a reviewer', () => reviewer.id],
    ['an admin', () => admin.id],
    ['a user that does not exist', () => '64b000000000000000000000'],
    ['a malformed id', () => 'not-an-id'],
  ])('rejects assignment to %s', async (label, getId) => {
    const res = await createTask({ assignedTo: getId() });

    expect(res.status).toBe(400);
    expect(res.body.errors.assignedTo).toBe('Tasks can only be assigned to an existing contributor');
    expect(await Task.countDocuments()).toBe(0);
  });

  it.each(['contributor', 'reviewer'])('forbids a %s from creating tasks', async (role) => {
    const token = role === 'contributor' ? contributor.token : reviewer.token;
    const res = await createTask({}, token);

    expect(res.status).toBe(403);
    expect(await Task.countDocuments()).toBe(0);
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/tasks').send(taskBody());
    expect(res.status).toBe(401);
  });
});

describe('Reading tasks by role', () => {
  let mine;
  let theirs;

  beforeEach(async () => {
    mine = (await createTask({ title: 'Mine' })).body.task;
    theirs = (await createTask({ title: 'Theirs', assignedTo: otherContributor.id })).body.task;
    await Task.updateOne({ _id: theirs.id }, { status: 'In Progress' });
  });

  it('shows admins every task', async () => {
    const res = await listTasks(admin.token);

    expect(res.status).toBe(200);
    expect(res.body.tasks.map((t) => t.title).sort()).toEqual(['Mine', 'Theirs']);
  });

  it('shows contributors only their own tasks on /api/tasks and /api/tasks/my', async () => {
    const all = await listTasks(contributor.token);
    const my = await request(app).get('/api/tasks/my').set(auth(contributor.token));

    expect(all.body.tasks.map((t) => t.title)).toEqual(['Mine']);
    expect(my.status).toBe(200);
    expect(my.body.tasks.map((t) => t.title)).toEqual(['Mine']);
  });

  it('shows reviewers only tasks that are in progress or completed', async () => {
    const res = await listTasks(reviewer.token);

    expect(res.body.tasks.map((t) => t.title)).toEqual(['Theirs']);
  });

  it.each([
    ['admin', () => admin.token],
    ['reviewer', () => reviewer.token],
  ])('does not offer /api/tasks/my to a %s', async (role, getToken) => {
    const res = await request(app).get('/api/tasks/my').set(auth(getToken()));
    expect(res.status).toBe(403);
  });

  it('lets each role open a task they can see', async () => {
    for (const token of [admin.token, contributor.token]) {
      const res = await request(app).get(`/api/tasks/${mine.id}`).set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.task.title).toBe('Mine');
    }
    const reviewerRes = await request(app).get(`/api/tasks/${theirs.id}`).set(auth(reviewer.token));
    expect(reviewerRes.status).toBe(200);
  });

  it('returns 404 for a task the user may not see, same as a missing task', async () => {
    const otherPersonsTask = await request(app).get(`/api/tasks/${theirs.id}`).set(auth(contributor.token));
    const notStarted = await request(app).get(`/api/tasks/${mine.id}`).set(auth(reviewer.token));
    const missing = await request(app).get('/api/tasks/64b000000000000000000000').set(auth(admin.token));
    const malformed = await request(app).get('/api/tasks/nope').set(auth(admin.token));

    for (const res of [otherPersonsTask, notStarted, missing, malformed]) {
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('Task not found');
    }
  });

  it('requires authentication to list tasks', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(401);
  });
});

describe('Search and filtering', () => {
  beforeEach(async () => {
    await createTask({ title: 'Fix login bug', description: 'Users get logged out', priority: 'High', deadline: inDays(2) });
    await createTask({ title: 'Update docs', description: 'Mention the LOGIN flow', priority: 'Low', deadline: inDays(5) });
    await createTask({ title: 'Design logo', description: 'Three options', priority: 'High', deadline: inDays(9) });
    await Task.updateOne({ title: 'Design logo' }, { status: 'Completed' });
  });

  const titles = (res) => res.body.tasks.map((t) => t.title);

  it('searches title and description, case-insensitively', async () => {
    const res = await listTasks(admin.token, { search: 'login' });
    expect(titles(res)).toEqual(['Fix login bug', 'Update docs']);
  });

  it('filters by status and priority, and combines filters', async () => {
    expect(titles(await listTasks(admin.token, { status: 'Completed' }))).toEqual(['Design logo']);
    expect(titles(await listTasks(admin.token, { priority: 'High' }))).toEqual(['Fix login bug', 'Design logo']);
    expect(titles(await listTasks(admin.token, { priority: 'High', search: 'login' }))).toEqual(['Fix login bug']);
  });

  it('sorts by nearest deadline first', async () => {
    expect(titles(await listTasks(admin.token))).toEqual(['Fix login bug', 'Update docs', 'Design logo']);
  });

  it('treats regex characters in the search as plain text', async () => {
    const res = await listTasks(admin.token, { search: '.*' });
    expect(res.status).toBe(200);
    expect(res.body.tasks).toEqual([]);
  });

  it('keeps role restrictions when filtering', async () => {
    // Reviewers only see started work, even when asking for Assigned tasks.
    const res = await listTasks(reviewer.token, { status: 'Assigned' });
    expect(res.body.tasks).toEqual([]);

    const contributorRes = await listTasks(otherContributor.token, { search: 'login' });
    expect(contributorRes.body.tasks).toEqual([]);
  });

  it('rejects invalid filter values', async () => {
    const res = await listTasks(admin.token, { status: 'Done', priority: 'Urgent' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['priority', 'status']);
  });
});

describe('PATCH /api/tasks/:id', () => {
  let task;
  beforeEach(async () => {
    task = (await createTask()).body.task;
  });

  const update = (body, token = admin.token, id = task.id) =>
    request(app).patch(`/api/tasks/${id}`).set(auth(token)).send(body);

  it('lets an admin edit fields and reassign', async () => {
    const res = await update({
      title: 'Revised title',
      priority: 'Low',
      assignedTo: otherContributor.id,
    });

    expect(res.status).toBe(200);
    expect(res.body.task).toMatchObject({
      title: 'Revised title',
      description: task.description,
      priority: 'Low',
      status: 'Assigned',
      assignedTo: { id: otherContributor.id },
    });
    expect(new Date(res.body.task.updatedAt).getTime()).toBeGreaterThan(new Date(task.updatedAt).getTime() - 1);
  });

  it('validates only the fields that were sent', async () => {
    const res = await update({ title: '', status: 'Done', deadline: inDays(-2) });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual({
      title: 'Title is required',
      status: 'Task status changes automatically with evidence and reviews',
      deadline: 'Deadline must be in the future',
    });
  });

  it.each(['In Progress', 'Completed'])('never accepts a status from the body (%s)', async (status) => {
    const res = await update({ status });

    expect(res.status).toBe(400);
    expect((await Task.findById(task.id)).status).toBe('Assigned');
  });

  it('rejects an empty update', async () => {
    const res = await update({});
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Provide at least one field to update');
  });

  it('rejects reassignment to a non-contributor', async () => {
    const res = await update({ assignedTo: reviewer.id });

    expect(res.status).toBe(400);
    expect((await Task.findById(task.id)).assignedTo.toString()).toBe(contributor.id);
  });

  it.each(['contributor', 'reviewer'])('forbids a %s from editing', async (role) => {
    const token = role === 'contributor' ? contributor.token : reviewer.token;
    const res = await update({ title: 'Hacked' }, token);

    expect(res.status).toBe(403);
    expect((await Task.findById(task.id)).title).toBe('Write onboarding guide');
  });

  it('returns 404 for a missing task', async () => {
    const res = await update({ title: 'x' }, admin.token, '64b000000000000000000000');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/tasks/:id/status', () => {
  let task;
  beforeEach(async () => {
    task = (await createTask()).body.task;
  });

  const setStatus = (status, token, id = task.id) =>
    request(app).patch(`/api/tasks/${id}/status`).set(auth(token)).send({ status });

  it('lets the assigned contributor start their task', async () => {
    const res = await setStatus('In Progress', contributor.token);

    expect(res.status).toBe(200);
    expect(res.body.task.status).toBe('In Progress');
  });

  it('refuses to start a task twice', async () => {
    await setStatus('In Progress', contributor.token);
    const res = await setStatus('In Progress', contributor.token);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Task is already In Progress');
  });

  it('does not let a contributor mark a task Completed', async () => {
    const res = await setStatus('Completed', contributor.token);

    expect(res.status).toBe(400);
    expect((await Task.findById(task.id)).status).toBe('Assigned');
  });

  it("does not let a contributor change someone else's task", async () => {
    const res = await setStatus('In Progress', otherContributor.token);

    expect(res.status).toBe(404);
    expect((await Task.findById(task.id)).status).toBe('Assigned');
  });

  it.each(['admin', 'reviewer'])('is only for contributors (%s gets 403)', async (role) => {
    const token = role === 'admin' ? admin.token : reviewer.token;
    expect((await setStatus('In Progress', token)).status).toBe(403);
  });
});

describe('DELETE /api/tasks/:id', () => {
  let task;
  beforeEach(async () => {
    task = (await createTask()).body.task;
  });

  it('lets an admin delete a task', async () => {
    const res = await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));

    expect(res.status).toBe(204);
    expect(await Task.findById(task.id)).toBeNull();

    const again = await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));
    expect(again.status).toBe(404);
  });

  it.each(['contributor', 'reviewer'])('forbids a %s from deleting', async (role) => {
    const token = role === 'contributor' ? contributor.token : reviewer.token;
    const res = await request(app).delete(`/api/tasks/${task.id}`).set(auth(token));

    expect(res.status).toBe(403);
    expect(await Task.findById(task.id)).not.toBeNull();
  });
});

describe('Changing the role of a contributor with tasks', () => {
  const changeRole = (id, role) =>
    request(app).patch(`/api/users/${id}/role`).set(auth(admin.token)).send({ role });

  it('is blocked while they have open tasks', async () => {
    await createTask();
    const res = await changeRole(contributor.id, 'reviewer');

    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Reassign this user's 1 open task(s) before changing their role");
  });

  it('is allowed once their tasks are completed', async () => {
    const { body } = await createTask();
    await Task.updateOne({ _id: body.task.id }, { status: 'Completed' });

    const res = await changeRole(contributor.id, 'reviewer');
    expect(res.status).toBe(200);
  });
});
