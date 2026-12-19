import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeSubmission, makeTask, mockUpload, renderApp, signInAs, users } from '../test/utils';

const MB = 1024 * 1024;
const task = makeTask();

function makeFile(name, type, size = 1000) {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

// Signs in the assigned contributor and opens the submit page for task t1.
async function openForm({ submissions = [], routes = {} } = {}) {
  signInAs(users.contributor, {
    'GET /api/tasks/t1': { body: { task } },
    'GET /api/tasks/t1/submissions': { body: { submissions } },
    'GET /api/submissions/s1': { body: { submission: { ...makeSubmission(), task: { id: 't1', title: task.title, assignedTo: users.contributor.id } } } },
    ...routes,
  });
  // applyAccept: false lets tests pick files the input's `accept` would hide,
  // the way a user can with "All files" in the file picker.
  const user = userEvent.setup({ applyAccept: false });
  renderApp('/tasks/t1/submit');
  await screen.findByRole('heading', { name: 'Submit evidence' });
  return user;
}

const submit = (user) => user.click(screen.getByRole('button', { name: 'Submit evidence' }));

describe('Submitting files', () => {
  it('uploads an image with its description and opens the submission', async () => {
    const requests = mockUpload({ status: 201, body: { submission: makeSubmission() } });
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('shot.png', 'image/png', 2 * MB));
    expect(screen.getByText('shot.png · 2.0 MB')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Description (optional)'), 'Live page');
    await submit(user);

    expect(await screen.findByRole('heading', { name: 'Submission version 1' })).toBeInTheDocument();
    expect(requests).toHaveLength(1);
    const { url, headers, formData } = requests[0];
    expect(url).toBe('/api/tasks/t1/submissions');
    expect(headers.Authorization).toBe('Bearer test-token');
    expect(formData.get('type')).toBe('image');
    expect(formData.get('file').name).toBe('shot.png');
    expect(formData.get('description')).toBe('Live page');
    expect(formData.get('url')).toBeNull();
  });

  it('uploads a PDF', async () => {
    const requests = mockUpload({ status: 201, body: { submission: makeSubmission() } });
    const user = await openForm();

    await user.click(screen.getByLabelText('PDF'));
    await user.upload(screen.getByLabelText('PDF file'), makeFile('report.pdf', 'application/pdf', 8 * MB));
    await submit(user);

    await screen.findByRole('heading', { name: 'Submission version 1' });
    expect(requests[0].formData.get('type')).toBe('pdf');
    expect(requests[0].formData.get('file').name).toBe('report.pdf');
  });

  it('shows upload progress and disables the form while uploading', async () => {
    const requests = mockUpload({ status: 201, body: { submission: makeSubmission() } }, { manual: true });
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('shot.png', 'image/png'));
    await submit(user);

    act(() => requests[0].progress(40));
    expect(screen.getByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('Uploading… 40%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled();
    expect(screen.getByLabelText('Description (optional)')).toBeDisabled();

    act(() => requests[0].progress(100));
    expect(screen.getByText('Processing…')).toBeInTheDocument();

    act(() => requests[0].respond());
    expect(await screen.findByRole('heading', { name: 'Submission version 1' })).toBeInTheDocument();
  });

  it.each([
    ['a GIF as an image', 'Image', makeFile('anim.gif', 'image/gif'), 'The file must be JPEG'],
    ['a Word document as a PDF', 'PDF', makeFile('notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 'The file must be PDF'],
  ])('rejects %s before uploading', async (label, typeLabel, file, message) => {
    const requests = mockUpload();
    const user = await openForm();

    await user.click(screen.getByLabelText(typeLabel));
    await user.upload(screen.getByLabelText(`${typeLabel} file`), file);
    await submit(user);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('rejects an oversized image before uploading', async () => {
    const requests = mockUpload();
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('huge.png', 'image/png', 6 * MB));
    await submit(user);

    expect(screen.getByText('The file is too large (6.0 MB). Maximum is 5.0 MB')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('requires a file', async () => {
    const requests = mockUpload();
    const user = await openForm();

    await submit(user);

    expect(screen.getByText('Choose a file (JPEG, PNG or WebP, up to 5 MB)')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });
});

describe('Submitting links', () => {
  it.each([
    ['', 'Enter a link to your evidence'],
    ['not a link', 'Enter a valid URL starting with http:// or https://'],
    ['javascript:alert(1)', 'Enter a valid URL starting with http:// or https://'],
  ])('rejects %p', async (url, message) => {
    const requests = mockUpload();
    const user = await openForm();

    await user.click(screen.getByLabelText('Link'));
    if (url) await user.type(screen.getByRole('textbox', { name: 'Link' }), url);
    await submit(user);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('submits a valid link without a file', async () => {
    const requests = mockUpload({ status: 201, body: { submission: makeSubmission() } });
    const user = await openForm();

    await user.click(screen.getByLabelText('Link'));
    await user.type(screen.getByRole('textbox', { name: 'Link' }), 'https://github.com/acme/site/pull/42');
    await submit(user);

    await screen.findByRole('heading', { name: 'Submission version 1' });
    expect(requests[0].formData.get('type')).toBe('url');
    expect(requests[0].formData.get('url')).toBe('https://github.com/acme/site/pull/42');
    expect(requests[0].formData.get('file')).toBeNull();
  });
});

describe('Upload failures', () => {
  it('shows the server error and keeps the form so the user can retry', async () => {
    mockUpload({ status: 502, body: { message: 'The file could not be uploaded. Please try again' } });
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('shot.png', 'image/png'));
    await user.type(screen.getByLabelText('Description (optional)'), 'keep me');
    await submit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('The file could not be uploaded. Please try again');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Description (optional)')).toHaveValue('keep me');
    expect(screen.getByRole('button', { name: 'Submit evidence' })).toBeEnabled();
  });

  it('shows the server field error for a file it refused', async () => {
    mockUpload({ status: 400, body: { message: 'Validation failed', errors: { file: 'The file must be a JPEG, PNG or WebP image' } } });
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('fake.png', 'image/png'));
    await submit(user);

    expect(await screen.findByText('The file must be a JPEG, PNG or WebP image')).toBeInTheDocument();
    expect(screen.getByLabelText('Image file')).toHaveAttribute('aria-invalid', 'true');
  });

  it('explains a network failure', async () => {
    mockUpload({ networkError: true });
    const user = await openForm();

    await user.upload(screen.getByLabelText('Image file'), makeFile('shot.png', 'image/png'));
    await submit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed: could not reach the server');
  });
});

describe('When submitting is allowed', () => {
  it('explains a rejection and submits the next version', async () => {
    mockUpload();
    await openForm({ submissions: [makeSubmission({ status: 'Rejected' })] });

    expect(screen.getByText(/version 2/)).toBeInTheDocument();
    expect(screen.getByText(/Version 1 was rejected/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit evidence' })).toBeInTheDocument();
  });

  it.each([
    ['Pending Review', 'Your latest submission is awaiting review.'],
    ['Approved', 'Your evidence has been approved. It can no longer be changed.'],
  ])('hides the form when the latest submission is %s', async (status, message) => {
    mockUpload();
    await openForm({ submissions: [makeSubmission({ status })] });

    expect(screen.getByRole('status')).toHaveTextContent(message);
    expect(screen.queryByRole('button', { name: 'Submit evidence' })).not.toBeInTheDocument();
  });

  it('shows "Task not found" for a task that is not yours', async () => {
    signInAs(users.contributor, { 'GET /api/tasks/t1': { status: 404, body: { message: 'Task not found' } } });
    renderApp('/tasks/t1/submit');

    expect(await screen.findByRole('alert')).toHaveTextContent('Task not found');
  });

  it.each(['admin', 'reviewer'])('is not available to a %s', async (role) => {
    signInAs(users[role]);
    renderApp('/tasks/t1/submit');

    expect(await screen.findByRole('heading', { name: role === 'admin' ? 'Overview' : 'Review queue' })).toBeInTheDocument();
  });
});
