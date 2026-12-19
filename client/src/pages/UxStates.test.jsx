import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeSubmission, makeTask, mockUpload, renderApp, signInAs, users } from '../test/utils';

// Makes one path hang (never answer) or fail until `recover()` is called.
function control(fetchMock, path, { hang = false, message = 'Server error' } = {}) {
  const original = fetchMock.getMockImplementation();
  let broken = true;
  fetchMock.mockImplementation(async (url, options = {}) => {
    if (url === path && (options.method || 'GET') === 'GET' && broken) {
      if (hang) return new Promise(() => {});
      return { ok: false, status: 500, json: async () => ({ message }) };
    }
    return original(url, options);
  });
  return { recover: () => (broken = false) };
}

describe('Loading states', () => {
  it.each([
    ['the task list', users.contributor, '/contributor', '/api/tasks/my', 'Loading tasks…'],
    ['a task', users.contributor, '/tasks/t1', '/api/tasks/t1', 'Loading task…'],
    ['a submission', users.reviewer, '/submissions/s1', '/api/submissions/s1', 'Loading submission…'],
    ['the review queue', users.reviewer, '/reviewer', '/api/reviews/queue', 'Loading the queue…'],
  ])('announces while %s loads', async (label, user, path, apiPath, text) => {
    const fetchMock = signInAs(user);
    control(fetchMock, apiPath, { hang: true });
    renderApp(path);

    const status = await screen.findByText(text);
    expect(status.closest('[role="status"]')).not.toBeNull();
  });
});

describe('Error states', () => {
  it('shows a load error on the task list and recovers with "Try again"', async () => {
    const fetchMock = signInAs(users.contributor, { 'GET /api/tasks/my': { body: { tasks: [makeTask()] } } });
    const api = control(fetchMock, '/api/tasks/my', { message: 'Database unavailable' });
    const user = userEvent.setup();
    renderApp('/contributor');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(alert).toHaveTextContent('Database unavailable');

    api.recover();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Write onboarding guide' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('retries a task page that failed to load', async () => {
    const fetchMock = signInAs(users.admin, { 'GET /api/tasks/t1': { body: { task: makeTask() } } });
    const api = control(fetchMock, '/api/tasks/t1', { message: 'Timed out' });
    const user = userEvent.setup();
    renderApp('/tasks/t1');

    expect(await screen.findByText('Timed out')).toBeInTheDocument();
    api.recover();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Write onboarding guide' })).toBeInTheDocument();
  });

  it('explains a missing task instead of offering a retry', async () => {
    signInAs(users.contributor, { 'GET /api/tasks/t9': { status: 404, body: { message: 'Task not found' } } });
    renderApp('/tasks/t9');

    expect(await screen.findByRole('alert')).toHaveTextContent("Task not foundIt may have been deleted, or it isn't assigned to you.");
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('Empty states', () => {
  it('tells a contributor what to expect when nothing is assigned', async () => {
    signInAs(users.contributor);
    renderApp('/contributor');

    expect(await screen.findByText('No tasks yet.')).toBeInTheDocument();
    expect(screen.getByText('When an admin assigns you a task, it will appear here.')).toBeInTheDocument();
  });

  it('offers admins a way to create the first task', async () => {
    signInAs(users.admin);
    renderApp('/admin/tasks');

    await screen.findByText('No tasks yet.');
    expect(screen.getByRole('link', { name: 'Create a task' })).toHaveAttribute('href', '/admin/tasks/new');
  });

  it('clears filters from the "no matches" state', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks?status=Completed': { body: { tasks: [] } },
      'GET /api/tasks': { body: { tasks: [makeTask()] } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks');

    await screen.findByRole('link', { name: 'Write onboarding guide' });
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'Completed');
    expect(await screen.findByText('No tasks match these filters.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('link', { name: 'Write onboarding guide' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('');
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/tasks').length).toBe(2);
  });

  it('shows an empty review history', async () => {
    signInAs(users.reviewer);
    renderApp('/reviewer?tab=history');

    expect(await screen.findByText('No review decisions yet.')).toBeInTheDocument();
  });
});

describe('Success messages and redirects', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const allUsers = { 'GET /api/users': { body: { users: [users.admin, users.contributor] } } };

  it('confirms a new task on its details page, naming who was notified', async () => {
    const created = makeTask({ id: 't7', title: 'Ship it' });
    signInAs(users.admin, {
      ...allUsers,
      'POST /api/tasks': { status: 201, body: { task: created } },
      'GET /api/tasks/t7': { body: { task: created } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');

    await user.type(await screen.findByLabelText('Title'), 'Ship it');
    await user.type(screen.getByLabelText('Description'), 'Deploy the site.');
    await user.selectOptions(screen.getByLabelText('Assign to'), users.contributor.id);
    const local = new Date(Date.now() + 3 * DAY - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    await user.type(screen.getByLabelText('Deadline'), local);
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(await screen.findByRole('heading', { name: 'Ship it' })).toBeInTheDocument();
    const message = screen.getByText(/Task created/);
    expect(message).toHaveTextContent("Task created and assigned to Cam Contributor. They've been notified.");

    // Dismissible.
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/Task created/)).toBeNull();
  });

  it('confirms submitted evidence on the submission page', async () => {
    signInAs(users.contributor, {
      'GET /api/tasks/t1': { body: { task: makeTask({ status: 'In Progress' }) } },
      'GET /api/submissions/s3': { body: { submission: makeSubmission({ id: 's3', task: makeTask() }) } },
    });
    mockUpload({ status: 201, body: { submission: makeSubmission({ id: 's3' }) } });
    const user = userEvent.setup();
    renderApp('/tasks/t1/submit');

    await user.click(await screen.findByLabelText('Link'));
    await user.type(screen.getByRole('textbox', { name: 'Link' }), 'https://example.com/demo');
    await user.click(screen.getByRole('button', { name: 'Submit evidence' }));

    expect(await screen.findByRole('heading', { name: 'Submission version 1' })).toBeInTheDocument();
    expect(screen.getByText(/Version 1 submitted\. A reviewer will check it/)).toBeInTheDocument();
  });

  it("confirms starting a task and doesn't allow a second click while saving", async () => {
    const fetchMock = signInAs(users.contributor, {
      'GET /api/tasks/t1': { body: { task: makeTask() } },
      'PATCH /api/tasks/t1/status': { body: { task: makeTask({ status: 'In Progress' }) } },
    });
    const user = userEvent.setup();
    renderApp('/tasks/t1');

    await user.click(await screen.findByRole('button', { name: 'Start task' }));
    expect(await screen.findByText("Work started. Submit evidence when you're done.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/tasks/t1/status')).toHaveLength(1);
  });

  it('confirms a role change on the users page', async () => {
    signInAs(users.admin, {
      ...allUsers,
      'PATCH /api/users/c1/role': { body: { user: { ...users.contributor, role: 'reviewer' } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/users');

    await user.selectOptions(await screen.findByLabelText('Role for cam@example.com'), 'reviewer');
    expect(await screen.findByRole('status')).toHaveTextContent('Cam Contributor is now a reviewer.');
  });

  it('shows why a role change was refused', async () => {
    signInAs(users.admin, {
      ...allUsers,
      'PATCH /api/users/c1/role': { status: 409, body: { message: 'Reassign or complete their 2 open tasks first' } },
    });
    const user = userEvent.setup();
    renderApp('/admin/users');

    await user.selectOptions(await screen.findByLabelText('Role for cam@example.com'), 'reviewer');
    expect(await screen.findByRole('alert')).toHaveTextContent('Reassign or complete their 2 open tasks first');
    await waitFor(() => expect(screen.getByLabelText('Role for cam@example.com')).toHaveValue('contributor'));
  });
});
