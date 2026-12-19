const request = require('supertest');
const app = require('../src/app');
const AuditLog = require('../src/models/AuditLog');
const Notification = require('../src/models/Notification');
const Submission = require('../src/models/Submission');
const Task = require('../src/models/Task');
const db = require('./helpers/db');
const { createUser, auth } = require('./helpers/users');

jest.mock('../src/services/cloudinary');

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days) => new Date(Date.now() + days * DAY).toISOString();

let admin;
let cam;
let dee;
let rui;
let ria;

// Small API helpers: every action goes through the real endpoints.
const api = {
  createTask: (body, token = admin.token) =>
    request(app)
      .post('/api/tasks')
      .set(auth(token))
      .send({ description: 'Do the work', deadline: inDays(5), assignedTo: cam.id, ...body }),
  updateTask: (id, body) => request(app).patch(`/api/tasks/${id}`).set(auth(admin.token)).send(body),
  submit: (taskId, token = cam.token) =>
    request(app).post(`/api/tasks/${taskId}/submissions`).set(auth(token)).send({ type: 'url', url: 'https://example.com/proof' }),
  approve: (id, token = rui.token) => request(app).post(`/api/submissions/${id}/approve`).set(auth(token)).send({}),
  reject: (id, token = rui.token) =>
    request(app).post(`/api/submissions/${id}/reject`).set(auth(token)).send({ reason: 'Screenshot is missing' }),
  activity: (taskId, token = admin.token) => request(app).get(`/api/tasks/${taskId}/activity`).set(auth(token)),
  stats: (token) => request(app).get('/api/stats').set(auth(token)),
  notifications: (token) => request(app).get('/api/notifications').set(auth(token)),
};

beforeAll(db.connect);
beforeEach(async () => {
  admin = await createUser('admin');
  cam = await createUser('contributor', 'cam@example.com');
  dee = await createUser('contributor', 'dee@example.com');
  rui = await createUser('reviewer', 'rui@example.com');
  ria = await createUser('reviewer', 'ria@example.com');
});
afterEach(async () => {
  jest.restoreAllMocks();
  await db.clear();
});
afterAll(db.close);

describe('Audit trail', () => {
  it('records the whole lifecycle with actor, task, submission and details', async () => {
    const task = (await api.createTask({ title: 'Ship page', priority: 'High' })).body.task;
    await api.updateTask(task.id, { title: 'Ship landing page', priority: 'Low' });
    const v1 = (await api.submit(task.id)).body.submission;
    await api.reject(v1.id);
    const v2 = (await api.submit(task.id)).body.submission;
    await api.approve(v2.id, ria.token);

    const res = await api.activity(task.id);
    expect(res.status).toBe(200);

    // Newest first.
    const rows = res.body.activity.map((entry) => [entry.action, entry.actor.name, entry.submission ?? null]);
    expect(rows).toEqual([
      ['submission.approved', 'reviewer user', v2.id],
      ['submission.resubmitted', 'contributor user', v2.id],
      ['submission.rejected', 'reviewer user', v1.id],
      ['submission.submitted', 'contributor user', v1.id],
      ['task.updated', 'admin user', null],
      ['task.assigned', 'admin user', null],
      ['task.created', 'admin user', null],
    ]);

    const byAction = Object.fromEntries(res.body.activity.map((entry) => [entry.action, entry]));
    expect(byAction['task.created'].details).toMatchObject({ title: 'Ship page', priority: 'High' });
    expect(byAction['task.assigned'].details).toEqual({ to: { id: cam.id, name: 'contributor user' } });
    expect(byAction['task.updated'].details).toEqual({
      changes: { title: { from: 'Ship page', to: 'Ship landing page' }, priority: { from: 'High', to: 'Low' } },
    });
    expect(byAction['submission.rejected'].details).toEqual({ version: 1, reason: 'Screenshot is missing' });
    expect(byAction['submission.approved'].details).toEqual({ version: 2 });
    expect(byAction['submission.approved'].actor.id).toBe(ria.id);
    for (const entry of res.body.activity) {
      expect(entry.task).toBe(task.id);
      expect(new Date(entry.createdAt).getTime()).not.toBeNaN();
    }
  });

  it('records a reassignment from and to, plus who did it', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    await api.updateTask(task.id, { assignedTo: dee.id });

    const [latest] = (await api.activity(task.id)).body.activity;
    expect(latest).toMatchObject({
      action: 'task.assigned',
      actor: { id: admin.id },
      details: { from: { id: cam.id }, to: { id: dee.id } },
    });
  });

  it('records starting a task, and nothing for an edit that changes nothing', async () => {
    const task = (await api.createTask({ title: 'T', priority: 'High' })).body.task;
    await api.updateTask(task.id, { title: 'T', priority: 'High' });
    await request(app).patch(`/api/tasks/${task.id}/status`).set(auth(cam.token)).send({ status: 'In Progress' });

    const actions = (await api.activity(task.id)).body.activity.map((entry) => entry.action);
    expect(actions).toEqual(['task.started', 'task.assigned', 'task.created']);
  });

  it('writes nothing for failed actions', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    const before = await AuditLog.countDocuments();

    await api.createTask({ title: '' }); // invalid
    await api.createTask({ title: 'X' }, cam.token); // forbidden
    await api.submit(task.id, dee.token); // not their task
    const v1 = (await api.submit(task.id)).body.submission;
    await api.approve(v1.id, admin.token); // admins can't review
    await api.reject(v1.id);
    await api.reject(v1.id); // duplicate: 409

    const actions = (await AuditLog.find().sort({ _id: 1 })).slice(before).map((entry) => entry.action);
    expect(actions).toEqual(['submission.submitted', 'submission.rejected']);
  });

  it('takes the actor from the login, never from the request body', async () => {
    const res = await api.createTask({ title: 'T', actor: rui.id, createdBy: rui.id, action: 'task.deleted' });

    const entries = await AuditLog.find({ task: res.body.task.id }).sort({ _id: 1 });
    expect(entries.map((entry) => entry.actor.toString())).toEqual([admin.id, admin.id]);
    expect(entries.map((entry) => entry.action)).toEqual(['task.created', 'task.assigned']);
  });

  it('keeps the trail when the task is deleted, and records the deletion', async () => {
    const task = (await api.createTask({ title: 'Doomed' })).body.task;
    await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));

    const entries = await AuditLog.find({ task: task.id }).sort({ _id: 1 });
    expect(entries.map((entry) => entry.action)).toEqual(['task.created', 'task.assigned', 'task.deleted']);
    expect(entries[2].details).toEqual({ title: 'Doomed' });
  });

  it('shows the activity only to people who can see the task', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;

    expect((await api.activity(task.id, cam.token)).status).toBe(200);
    expect((await api.activity(task.id, dee.token)).status).toBe(404); // not their task
    expect((await api.activity(task.id, rui.token)).status).toBe(404); // reviewers: started tasks only
    expect((await request(app).get(`/api/tasks/${task.id}/activity`)).status).toBe(401);
  });

  it('cannot be changed or deleted through the API', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    const [entry] = await AuditLog.find({ task: task.id }).sort({ _id: 1 });

    for (const method of ['post', 'put', 'patch', 'delete']) {
      for (const path of [`/api/tasks/${task.id}/activity`, `/api/tasks/${task.id}/activity/${entry.id}`]) {
        const res = await request(app)[method](path).set(auth(admin.token)).send({ action: 'task.deleted' });
        expect(res.status).toBe(404);
      }
    }
    expect(await AuditLog.countDocuments({ task: task.id })).toBe(2);
    expect((await AuditLog.findById(entry.id)).action).toBe('task.created');
  });

  it('refuses updates and deletes even from application code', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    const entry = await AuditLog.findOne({ task: task.id });

    await expect(AuditLog.updateOne({ _id: entry._id }, { action: 'task.deleted' })).rejects.toThrow('append-only');
    await expect(AuditLog.findOneAndUpdate({ _id: entry._id }, { details: {} })).rejects.toThrow('append-only');
    await expect(AuditLog.deleteMany({})).rejects.toThrow('append-only');
    await expect(AuditLog.findOneAndDelete({ _id: entry._id })).rejects.toThrow('append-only');
    await expect(entry.deleteOne()).rejects.toThrow('append-only');
    entry.action = 'task.deleted';
    await expect(entry.save()).rejects.toThrow('append-only');

    expect(await AuditLog.countDocuments({ task: task.id })).toBe(2);
  });

  it('does not fail the action if writing the audit record fails', async () => {
    jest.spyOn(AuditLog, 'insertMany').mockRejectedValueOnce(new Error('disk full'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await api.createTask({ title: 'Still created' });

    expect(res.status).toBe(201);
    expect(errorSpy).toHaveBeenCalledWith('Audit log write failed:', 'disk full');
  });
});

describe('Dashboard statistics', () => {
  // Builds a known state through the API. Expected numbers are listed by hand
  // and also re-counted straight from the database below.
  async function buildScenario() {
    const t1 = (await api.createTask({ title: 'Untouched' })).body.task; // cam, Assigned
    const t2 = (await api.createTask({ title: 'Approved work' })).body.task; // cam
    const t3 = (await api.createTask({ title: 'Rejected twice' })).body.task; // cam
    const t4 = (await api.createTask({ title: 'Dee pending', assignedTo: dee.id })).body.task; // dee
    await api.createTask({ title: 'Dee not started', assignedTo: dee.id });

    await api.approve((await api.submit(t2.id)).body.submission.id, rui.token); // t2 Completed
    await api.reject((await api.submit(t3.id)).body.submission.id, rui.token);
    await api.reject((await api.submit(t3.id)).body.submission.id, ria.token); // t3 In Progress
    await api.submit(t4.id, dee.token); // t4 In Progress, pending

    // An overdue task: deadline moved into the past directly (the API refuses past deadlines).
    await Task.updateOne({ _id: t1.id }, { deadline: new Date(Date.now() - DAY) });
    return { t1, t2, t3, t4 };
  }

  it('gives admins totals across everything', async () => {
    await buildScenario();
    const res = await api.stats(admin.token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      role: 'admin',
      stats: {
        totalTasks: 5,
        assignedTasks: 2,
        pendingReviews: 1,
        approvedSubmissions: 1,
        rejectedSubmissions: 2,
        overdueTasks: 1,
      },
    });

    // Cross-check against the records themselves.
    const { stats } = res.body;
    expect(stats.totalTasks).toBe(await Task.countDocuments());
    expect(stats.assignedTasks).toBe(await Task.countDocuments({ status: 'Assigned' }));
    expect(stats.pendingReviews).toBe(await Submission.countDocuments({ status: 'Pending Review' }));
    expect(stats.approvedSubmissions).toBe(await Submission.countDocuments({ status: 'Approved' }));
    expect(stats.rejectedSubmissions).toBe(await Submission.countDocuments({ status: 'Rejected' }));
    expect(stats.overdueTasks).toBe(await Task.countDocuments({ status: { $ne: 'Completed' }, deadline: { $lt: new Date() } }));
  });

  it('gives contributors only their own numbers', async () => {
    await buildScenario();

    expect((await api.stats(cam.token)).body).toEqual({
      role: 'contributor',
      stats: { assignedTasks: 1, inProgressTasks: 1, pendingReviews: 0, approvedSubmissions: 1, rejectedSubmissions: 2 },
    });
    expect((await api.stats(dee.token)).body.stats).toEqual({
      assignedTasks: 1,
      inProgressTasks: 1,
      pendingReviews: 1,
      approvedSubmissions: 0,
      rejectedSubmissions: 0,
    });
  });

  it('gives reviewers the shared queue and their own decisions', async () => {
    await buildScenario();

    expect((await api.stats(rui.token)).body).toEqual({
      role: 'reviewer',
      stats: { pendingReviews: 1, reviewedSubmissions: 2, approvedSubmissions: 1, rejectedSubmissions: 1 },
    });
    expect((await api.stats(ria.token)).body.stats).toEqual({
      pendingReviews: 1,
      reviewedSubmissions: 1,
      approvedSubmissions: 0,
      rejectedSubmissions: 1,
    });
  });

  it('returns zeros on an empty database and needs a login', async () => {
    expect((await api.stats(admin.token)).body.stats).toEqual({
      totalTasks: 0,
      assignedTasks: 0,
      pendingReviews: 0,
      approvedSubmissions: 0,
      rejectedSubmissions: 0,
      overdueTasks: 0,
    });
    expect((await request(app).get('/api/stats')).status).toBe(401);
  });

  it('updates immediately because nothing is cached', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    expect((await api.stats(admin.token)).body.stats.pendingReviews).toBe(0);

    await api.submit(task.id);
    expect((await api.stats(admin.token)).body.stats.pendingReviews).toBe(1);
  });
});

describe('Notifications', () => {
  const messages = async (token) => (await api.notifications(token)).body.notifications.map((n) => [n.type, n.message]);

  it('notifies the assignee when a task is assigned or reassigned, and nobody else', async () => {
    const task = (await api.createTask({ title: 'Ship page' })).body.task;
    await api.updateTask(task.id, { assignedTo: dee.id });

    expect(await messages(cam.token)).toEqual([['task.assigned', 'admin user assigned you "Ship page"']]);
    expect(await messages(dee.token)).toEqual([['task.assigned', 'admin user assigned you "Ship page"']]);
    for (const user of [admin, rui]) expect(await messages(user.token)).toEqual([]);
  });

  it('does not notify again when an edit keeps the same assignee', async () => {
    const task = (await api.createTask({ title: 'T' })).body.task;
    await api.updateTask(task.id, { assignedTo: cam.id, title: 'T2' });

    expect(await Notification.countDocuments({ recipient: cam.id })).toBe(1);
  });

  it('tells the submitter about approvals and rejections, with the reason', async () => {
    const task = (await api.createTask({ title: 'Ship page' })).body.task;
    await api.reject((await api.submit(task.id)).body.submission.id);
    const v2 = (await api.submit(task.id)).body.submission;
    await api.approve(v2.id);

    expect(await messages(cam.token)).toEqual([
      ['submission.approved', 'Version 2 of "Ship page" was approved'],
      ['submission.rejected', 'Version 1 of "Ship page" was rejected: Screenshot is missing'],
      ['task.assigned', 'admin user assigned you "Ship page"'],
    ]);
    // Reviewers and admins aren't notified of their own decisions.
    expect(await messages(rui.token)).toEqual([]);
    const approved = await Notification.findOne({ type: 'submission.approved' });
    expect(approved.submission.toString()).toBe(v2.id);
    expect(approved.task.toString()).toBe(task.id);
  });

  it('counts unread, marks one or all as read, and is idempotent', async () => {
    await api.createTask({ title: 'A' });
    await api.createTask({ title: 'B' });
    await api.createTask({ title: 'C' });

    const list = await api.notifications(cam.token);
    expect(list.body.unreadCount).toBe(3);
    expect(list.body.notifications.every((n) => n.readAt === null)).toBe(true);
    expect((await request(app).get('/api/notifications/unread-count').set(auth(cam.token))).body).toEqual({ unreadCount: 3 });

    const id = list.body.notifications[0].id;
    const first = await request(app).patch(`/api/notifications/${id}/read`).set(auth(cam.token));
    expect(first.status).toBe(200);
    expect(first.body.unreadCount).toBe(2);
    const readAt = first.body.notification.readAt;
    expect(readAt).toEqual(expect.any(String));

    const again = await request(app).patch(`/api/notifications/${id}/read`).set(auth(cam.token));
    expect(again.body.notification.readAt).toBe(readAt); // unchanged
    expect(again.body.unreadCount).toBe(2);

    const all = await request(app).patch('/api/notifications/read-all').set(auth(cam.token));
    expect(all.body).toEqual({ updated: 2, unreadCount: 0 });
    expect((await api.notifications(cam.token)).body.unreadCount).toBe(0);
  });

  it("does not let anyone read or mark someone else's notifications", async () => {
    await api.createTask({ title: 'For cam' });
    await api.createTask({ title: 'For dee', assignedTo: dee.id });
    const camsId = (await api.notifications(cam.token)).body.notifications[0].id;

    // Dee's list contains only Dee's notification.
    expect(await messages(dee.token)).toEqual([['task.assigned', 'admin user assigned you "For dee"']]);

    for (const token of [dee.token, admin.token, rui.token]) {
      const res = await request(app).patch(`/api/notifications/${camsId}/read`).set(auth(token));
      expect(res.status).toBe(404);
    }
    // "Mark all" only touches the caller's own.
    await request(app).patch('/api/notifications/read-all').set(auth(dee.token));
    expect((await Notification.findById(camsId)).readAt).toBeNull();

    expect((await request(app).get('/api/notifications')).status).toBe(401);
    expect((await request(app).patch('/api/notifications/nope/read').set(auth(cam.token))).status).toBe(404);
  });

  it('removes notifications for a deleted task', async () => {
    const task = (await api.createTask({ title: 'Doomed' })).body.task;
    await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));

    expect(await messages(cam.token)).toEqual([]);
  });
});

describe('Recent activity feed (admin overview)', () => {
  const feed = (token, query = '') => request(app).get(`/api/activity${query}`).set(auth(token));

  it('lists the latest records across all tasks, newest first, with task titles', async () => {
    const one = (await api.createTask({ title: 'First' })).body.task;
    const two = (await api.createTask({ title: 'Second', assignedTo: dee.id })).body.task;
    await api.submit(one.id);

    const res = await feed(admin.token);
    expect(res.status).toBe(200);
    expect(res.body.activity.map((entry) => [entry.action, entry.task.title, entry.actor.name])).toEqual([
      ['submission.submitted', 'First', 'contributor user'],
      ['task.assigned', 'Second', 'admin user'],
      ['task.created', 'Second', 'admin user'],
      ['task.assigned', 'First', 'admin user'],
      ['task.created', 'First', 'admin user'],
    ]);
    expect(res.body.activity[1].task.id).toBe(two.id);
  });

  it('keeps records of deleted tasks, with the task left empty', async () => {
    const task = (await api.createTask({ title: 'Doomed' })).body.task;
    await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));

    const [latest] = (await feed(admin.token)).body.activity;
    expect(latest).toMatchObject({ action: 'task.deleted', task: null, details: { title: 'Doomed' } });
  });

  it('defaults to 20 records and caps the limit at 50', async () => {
    for (let i = 0; i < 13; i++) await api.createTask({ title: `T${i}` }); // 26 records

    expect((await feed(admin.token)).body.activity).toHaveLength(20);
    expect((await feed(admin.token, '?limit=5')).body.activity).toHaveLength(5);
    expect((await feed(admin.token, '?limit=500')).body.activity).toHaveLength(26);
    expect((await feed(admin.token, '?limit=abc')).body.activity).toHaveLength(20);
    expect((await feed(admin.token, '?limit=0')).body.activity).toHaveLength(1);
  });

  it('is for admins only', async () => {
    await api.createTask({ title: 'T' });

    for (const user of [cam, rui]) expect((await feed(user.token)).status).toBe(403);
    expect((await request(app).get('/api/activity')).status).toBe(401);
    for (const method of ['post', 'patch', 'delete']) {
      expect((await request(app)[method]('/api/activity').set(auth(admin.token))).status).toBe(404);
    }
  });
});
