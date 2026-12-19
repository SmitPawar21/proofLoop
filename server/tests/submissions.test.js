const request = require('supertest');
const app = require('../src/app');
const Task = require('../src/models/Task');
const Submission = require('../src/models/Submission');
const cloudinary = require('../src/services/cloudinary');
const db = require('./helpers/db');
const { createUser, auth } = require('./helpers/users');

// No real uploads: the Cloudinary wrapper is replaced with Jest mocks.
jest.mock('../src/services/cloudinary');

const MB = 1024 * 1024;
// Small buffers that start with each format's real signature bytes.
const files = {
  png: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]),
  jpeg: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]),
  webp: Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(100)]),
  pdf: Buffer.from('%PDF-1.7\n% fake pdf body\n'),
  exe: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]),
};
const padded = (buffer, size) => Buffer.concat([buffer, Buffer.alloc(size - buffer.length)]);

let admin;
let contributor;
let otherContributor;
let reviewer;
let task;

function fakeUploadResult(kind) {
  return {
    secure_url: `https://res.cloudinary.com/demo/${kind === 'pdf' ? 'raw' : 'image'}/upload/v1/evidence/abc.${kind === 'pdf' ? 'pdf' : 'png'}`,
    public_id: 'proofloop/evidence/abc',
    resource_type: kind === 'pdf' ? 'raw' : 'image',
  };
}

const submitFile = (type, buffer, filename, { token = contributor.token, taskId = task.id, description } = {}) => {
  const req = request(app).post(`/api/tasks/${taskId}/submissions`).set(auth(token)).field('type', type);
  if (description) req.field('description', description);
  return buffer ? req.attach('file', buffer, filename) : req;
};

const submitUrl = (url, { token = contributor.token, taskId = task.id, description } = {}) =>
  request(app).post(`/api/tasks/${taskId}/submissions`).set(auth(token)).send({ type: 'url', url, description });

const setLatestStatus = (status) =>
  Submission.findOneAndUpdate({ task: task.id }, { status }, { sort: { version: -1 } });

beforeAll(db.connect);
beforeEach(async () => {
  jest.resetAllMocks();
  cloudinary.isConfigured.mockReturnValue(true);
  cloudinary.uploadFile.mockImplementation(async (buffer, { kind }) => fakeUploadResult(kind));
  cloudinary.deleteFile.mockResolvedValue({ result: 'ok' });

  admin = await createUser('admin');
  contributor = await createUser('contributor');
  otherContributor = await createUser('contributor', 'other@example.com');
  reviewer = await createUser('reviewer');
  task = await Task.create({
    title: 'Ship the landing page',
    description: 'Build and deploy it',
    assignedTo: contributor.id,
    createdBy: admin.id,
    deadline: new Date(Date.now() + 7 * 24 * 3600 * 1000),
  });
  task = { id: task.id };
});
afterEach(db.clear);
afterAll(db.close);

describe('File uploads', () => {
  it.each([
    ['png', 'screenshot.png'],
    ['jpeg', 'photo.jpg'],
    ['webp', 'image.webp'],
  ])('accepts a valid %s image', async (kind, filename) => {
    const res = await submitFile('image', files[kind], filename, { description: 'Deployed page' });

    expect(res.status).toBe(201);
    expect(res.body.submission).toMatchObject({
      type: 'image',
      version: 1,
      status: 'Pending Review',
      description: 'Deployed page',
      url: expect.stringContaining('res.cloudinary.com'),
      file: { originalName: filename, mimeType: `image/${kind}`, size: files[kind].length },
      submittedBy: { id: contributor.id, name: 'contributor user' },
    });
    expect(res.body.submission.createdAt).toEqual(expect.any(String));
    // Storage details stay on the server.
    expect(res.body.submission.file).not.toHaveProperty('publicId');

    expect(cloudinary.uploadFile).toHaveBeenCalledWith(expect.any(Buffer), { kind: 'image', taskId: task.id });
    const stored = await Submission.findOne();
    expect(stored.file.publicId).toBe('proofloop/evidence/abc');
  });

  it('accepts a valid PDF and stores it as a raw Cloudinary file', async () => {
    const res = await submitFile('pdf', files.pdf, 'report.pdf');

    expect(res.status).toBe(201);
    expect(res.body.submission).toMatchObject({ type: 'pdf', file: { mimeType: 'application/pdf' } });
    expect(cloudinary.uploadFile).toHaveBeenCalledWith(expect.any(Buffer), { kind: 'pdf', taskId: task.id });
    expect((await Submission.findOne()).file.resourceType).toBe('raw');
  });

  it('moves an Assigned task to In Progress', async () => {
    await submitFile('pdf', files.pdf, 'report.pdf');
    expect((await Task.findById(task.id)).status).toBe('In Progress');
  });

  it.each([
    ['an executable renamed to .png', 'image', files.exe, 'evil.png'],
    ['a PDF sent as an image', 'image', files.pdf, 'report.png'],
    ['an image sent as a PDF', 'pdf', files.png, 'shot.pdf'],
    ['an SVG', 'image', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'icon.svg'],
  ])('rejects %s', async (label, type, buffer, filename) => {
    const res = await submitFile(type, buffer, filename);

    expect(res.status).toBe(400);
    expect(res.body.errors.file).toMatch(/^The file must be/);
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();
    expect(await Submission.countDocuments()).toBe(0);
  });

  it('rejects an image over 5 MB', async () => {
    const res = await submitFile('image', padded(files.png, 5 * MB + 1), 'big.png');

    expect(res.status).toBe(400);
    expect(res.body.errors.file).toBe('The file is too large. The maximum for this type is 5 MB');
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();
  });

  it('accepts a 6 MB PDF but rejects anything over 10 MB with 413', async () => {
    expect((await submitFile('pdf', padded(files.pdf, 6 * MB), 'ok.pdf')).status).toBe(201);
    await setLatestStatus('Rejected');

    const res = await submitFile('pdf', padded(files.pdf, 10 * MB + 1), 'huge.pdf');
    expect(res.status).toBe(413);
    expect(res.body.message).toBe('File is too large. The maximum is 10 MB');
    expect(cloudinary.uploadFile).toHaveBeenCalledTimes(1);
  });

  it('requires a file for image and PDF evidence', async () => {
    const res = await submitFile('image', null);

    expect(res.status).toBe(400);
    expect(res.body.errors.file).toBe('Attach a JPEG, PNG or WebP image');
  });

  it('rejects a missing or unknown type', async () => {
    const res = await submitFile('video', files.png, 'a.png');

    expect(res.status).toBe(400);
    expect(res.body.errors.type).toBe('Choose an evidence type: image, pdf or url');
  });

  it('rejects files sent in the wrong field or more than one file', async () => {
    const wrongField = await request(app)
      .post(`/api/tasks/${task.id}/submissions`)
      .set(auth(contributor.token))
      .field('type', 'image')
      .attach('attachment', files.png, 'a.png');
    expect(wrongField.status).toBe(400);

    const twoFiles = await request(app)
      .post(`/api/tasks/${task.id}/submissions`)
      .set(auth(contributor.token))
      .field('type', 'image')
      .attach('file', files.png, 'a.png')
      .attach('file', files.png, 'b.png');
    expect(twoFiles.status).toBe(400);
  });

  it('rejects a description over 1000 characters', async () => {
    const res = await submitFile('pdf', files.pdf, 'r.pdf', { description: 'x'.repeat(1001) });

    expect(res.status).toBe(400);
    expect(res.body.errors.description).toBe('Description must be at most 1000 characters');
  });
});

describe('Upload failures', () => {
  it('returns 502 and saves nothing when Cloudinary fails', async () => {
    cloudinary.uploadFile.mockRejectedValue(new Error('Cloudinary is down'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await submitFile('image', files.png, 'a.png');

    expect(res.status).toBe(502);
    expect(res.body.message).toBe('The file could not be uploaded. Please try again');
    expect(JSON.stringify(res.body)).not.toContain('Cloudinary is down');
    expect(await Submission.countDocuments()).toBe(0);
    expect((await Task.findById(task.id)).status).toBe('Assigned');
    errorSpy.mockRestore();
  });

  it('returns 503 for files when Cloudinary is not configured, but links still work', async () => {
    cloudinary.isConfigured.mockReturnValue(false);

    const fileRes = await submitFile('image', files.png, 'a.png');
    expect(fileRes.status).toBe(503);
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();

    const urlRes = await submitUrl('https://example.com/demo');
    expect(urlRes.status).toBe(201);
  });

  it('deletes the uploaded file if saving the submission fails', async () => {
    jest.spyOn(Submission, 'create').mockRejectedValueOnce(new Error('write failed'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await submitFile('image', files.png, 'a.png');

    expect(res.status).toBe(500);
    expect(cloudinary.deleteFile).toHaveBeenCalledWith('proofloop/evidence/abc', 'image');
    jest.restoreAllMocks();
  });
});

describe('External URLs', () => {
  it('accepts an http(s) link without calling Cloudinary', async () => {
    const res = await submitUrl('https://github.com/acme/site/pull/42', { description: 'The PR' });

    expect(res.status).toBe(201);
    expect(res.body.submission).toMatchObject({
      type: 'url',
      url: 'https://github.com/acme/site/pull/42',
      description: 'The PR',
    });
    expect(res.body.submission.file).toBeUndefined();
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();
  });

  it.each([
    ['', 'Enter a link to your evidence'],
    ['not a url', 'Enter a valid URL starting with http:// or https://'],
    ['javascript:alert(1)', 'Enter a valid URL starting with http:// or https://'],
    ['ftp://files.example.com/a', 'Enter a valid URL starting with http:// or https://'],
    ['http://localhost', 'Enter a valid URL starting with http:// or https://'],
    [`https://example.com/${'a'.repeat(2050)}`, 'Link must be at most 2048 characters'],
  ])('rejects %p', async (url, message) => {
    const res = await submitUrl(url);

    expect(res.status).toBe(400);
    expect(res.body.errors.url).toBe(message);
  });

  it('rejects a link with a file attached', async () => {
    const res = await request(app)
      .post(`/api/tasks/${task.id}/submissions`)
      .set(auth(contributor.token))
      .field('type', 'url')
      .field('url', 'https://example.com')
      .attach('file', files.png, 'a.png');

    expect(res.status).toBe(400);
    expect(res.body.errors.file).toBe('Do not attach a file when submitting a link');
  });
});

describe('Who can submit', () => {
  it('requires authentication', async () => {
    const res = await request(app).post(`/api/tasks/${task.id}/submissions`).send({ type: 'url', url: 'https://a.com' });
    expect(res.status).toBe(401);
  });

  it.each(['admin', 'reviewer'])('forbids a %s from submitting', async (role) => {
    const token = role === 'admin' ? admin.token : reviewer.token;
    const res = await submitFile('image', files.png, 'a.png', { token });

    expect(res.status).toBe(403);
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();
  });

  it("returns 404 when a contributor submits for someone else's task", async () => {
    const res = await submitFile('image', files.png, 'a.png', { token: otherContributor.token });

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Task not found');
    expect(cloudinary.uploadFile).not.toHaveBeenCalled();
    expect(await Submission.countDocuments()).toBe(0);
  });

  it.each([
    ['a task that does not exist', '64b000000000000000000000'],
    ['a malformed task id', 'nope'],
  ])('returns 404 for %s', async (label, taskId) => {
    const res = await submitUrl('https://example.com', { taskId });
    expect(res.status).toBe(404);
  });

  it('blocks submissions for a completed task', async () => {
    await Task.updateOne({ _id: task.id }, { status: 'Completed' });
    const res = await submitUrl('https://example.com');

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('This task is already completed');
  });

  it('follows reassignment: the new assignee can submit, the old one cannot', async () => {
    await Task.updateOne({ _id: task.id }, { assignedTo: otherContributor.id });

    expect((await submitUrl('https://example.com')).status).toBe(404);
    expect((await submitUrl('https://example.com', { token: otherContributor.token })).status).toBe(201);
  });
});

describe('Resubmission and history', () => {
  it('blocks a new submission while the previous one is pending', async () => {
    await submitUrl('https://example.com/v1');
    const res = await submitUrl('https://example.com/v2');

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Your previous submission is still awaiting review');
  });

  it('allows a corrected resubmission after rejection and keeps the history', async () => {
    await submitUrl('https://example.com/v1', { description: 'first try' });
    await setLatestStatus('Rejected');

    const res = await submitFile('pdf', files.pdf, 'fixed.pdf', { description: 'fixed' });
    expect(res.status).toBe(201);
    expect(res.body.submission.version).toBe(2);
    expect(res.body.submission.status).toBe('Pending Review');

    const history = await request(app).get(`/api/tasks/${task.id}/submissions`).set(auth(contributor.token));
    expect(history.status).toBe(200);
    expect(history.body.submissions.map((s) => [s.version, s.type, s.status])).toEqual([
      [2, 'pdf', 'Pending Review'],
      [1, 'url', 'Rejected'],
    ]);
    expect(history.body.submissions[1].description).toBe('first try');
  });

  it('blocks any further submission once evidence is approved', async () => {
    await submitUrl('https://example.com/v1');
    await setLatestStatus('Approved');

    const res = await submitUrl('https://example.com/v2');
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Your evidence has been approved. It can no longer be changed');
  });

  it('offers no way to edit or delete a submission', async () => {
    const { body } = await submitUrl('https://example.com/v1');
    const id = body.submission.id;

    for (const method of ['patch', 'put', 'delete']) {
      const res = await request(app)[method](`/api/submissions/${id}`).set(auth(contributor.token)).send({ url: 'https://evil.com' });
      expect(res.status).toBe(404);
    }
    expect((await Submission.findById(id)).url).toBe('https://example.com/v1');
  });
});

describe('Reading submissions', () => {
  let submissionId;
  beforeEach(async () => {
    submissionId = (await submitUrl('https://example.com/v1')).body.submission.id;
  });

  it('lets the contributor, admins and reviewers read it', async () => {
    // Submitting moved the task to In Progress, so reviewers can see it.
    for (const token of [contributor.token, admin.token, reviewer.token]) {
      const res = await request(app).get(`/api/submissions/${submissionId}`).set(auth(token));
      expect(res.status).toBe(200);
      expect(res.body.submission).toMatchObject({
        id: submissionId,
        task: { id: task.id, title: 'Ship the landing page' },
        submittedBy: { name: 'contributor user' },
      });
    }
  });

  it('hides submissions from contributors who cannot see the task', async () => {
    const one = await request(app).get(`/api/submissions/${submissionId}`).set(auth(otherContributor.token));
    const list = await request(app).get(`/api/tasks/${task.id}/submissions`).set(auth(otherContributor.token));

    expect(one.status).toBe(404);
    expect(one.body.message).toBe('Submission not found');
    expect(list.status).toBe(404);
  });

  it('returns 404 for unknown and malformed ids', async () => {
    for (const id of ['64b000000000000000000000', 'nope']) {
      const res = await request(app).get(`/api/submissions/${id}`).set(auth(admin.token));
      expect(res.status).toBe(404);
    }
  });

  it('removes submissions and their files when the task is deleted', async () => {
    await setLatestStatus('Rejected');
    await submitFile('image', files.png, 'a.png');

    const res = await request(app).delete(`/api/tasks/${task.id}`).set(auth(admin.token));

    expect(res.status).toBe(204);
    expect(await Submission.countDocuments()).toBe(0);
    expect(cloudinary.deleteFile).toHaveBeenCalledTimes(1);
    expect(cloudinary.deleteFile).toHaveBeenCalledWith('proofloop/evidence/abc', 'image');
  });
});
