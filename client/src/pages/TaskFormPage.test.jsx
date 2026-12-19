import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeTask, renderApp, requestBody, signInAs, users } from '../test/utils';
import { toDateTimeLocal } from '../utils/tasks';

const DAY = 24 * 60 * 60 * 1000;
const allUsers = { 'GET /api/users': { body: { users: Object.values(users) } } };

async function fillCreateForm(user, { deadline = toDateTimeLocal(Date.now() + 3 * DAY) } = {}) {
  await user.type(screen.getByLabelText('Title'), 'Write onboarding guide');
  await user.type(screen.getByLabelText('Description'), 'Cover setup and tooling.');
  await user.selectOptions(screen.getByLabelText('Assign to'), users.contributor.id);
  await user.selectOptions(screen.getByLabelText('Priority'), 'High');
  await user.type(screen.getByLabelText('Deadline'), deadline);
}

describe('Create task form', () => {
  it('only offers contributors in the assignee list', async () => {
    signInAs(users.admin, allUsers);
    renderApp('/admin/tasks/new');

    const select = await screen.findByLabelText('Assign to');
    const labels = within(select).getAllByRole('option').map((option) => option.textContent);
    expect(labels).toEqual(['Choose a contributor', 'Cam Contributor (cam@example.com)']);
  });

  it('shows errors for missing fields and does not call the API', async () => {
    const fetchMock = signInAs(users.admin, allUsers);
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');

    await user.click(await screen.findByRole('button', { name: 'Create task' }));

    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
    expect(screen.getAllByText('Choose a contributor')).toHaveLength(2); // option + error
    expect(screen.getByText('Deadline is required')).toBeInTheDocument();
    expect(requestBody(fetchMock, 'POST', '/api/tasks')).toBeUndefined();
  });

  it('rejects a deadline in the past', async () => {
    signInAs(users.admin, allUsers);
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');
    await screen.findByLabelText('Title');

    await fillCreateForm(user, { deadline: toDateTimeLocal(Date.now() - DAY) });
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(screen.getByText('Deadline must be in the future')).toBeInTheDocument();
  });

  it('creates the task and opens its details page', async () => {
    const created = makeTask({ id: 'new1' });
    const fetchMock = signInAs(users.admin, {
      ...allUsers,
      'POST /api/tasks': { status: 201, body: { task: created } },
      'GET /api/tasks/new1': { body: { task: created } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');
    await screen.findByLabelText('Title');

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(await screen.findByRole('heading', { name: 'Write onboarding guide' })).toBeInTheDocument();
    const body = requestBody(fetchMock, 'POST', '/api/tasks');
    expect(body).toMatchObject({
      title: 'Write onboarding guide',
      description: 'Cover setup and tooling.',
      assignedTo: users.contributor.id,
      priority: 'High',
    });
    expect(new Date(body.deadline).getTime()).toBeGreaterThan(Date.now());
    expect(body).not.toHaveProperty('status');
  });

  it('shows assignment errors from the server next to the field', async () => {
    signInAs(users.admin, {
      ...allUsers,
      'POST /api/tasks': {
        status: 400,
        body: {
          message: 'Validation failed',
          errors: { assignedTo: 'Tasks can only be assigned to an existing contributor' },
        },
      },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');
    await screen.findByLabelText('Title');

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create task' }));

    expect(await screen.findByText('Tasks can only be assigned to an existing contributor')).toBeInTheDocument();
    expect(screen.getByLabelText('Assign to')).toHaveAttribute('aria-invalid', 'true');
  });

  it('is not reachable by contributors', async () => {
    signInAs(users.contributor);
    renderApp('/admin/tasks/new');

    expect(await screen.findByRole('heading', { name: 'My tasks' })).toBeInTheDocument();
  });
});

describe('Edit task form', () => {
  it('loads the task and sends only the fields that changed', async () => {
    // An overdue task: the unchanged past deadline must not block saving.
    const task = makeTask({ deadline: new Date(Date.now() - DAY).toISOString() });
    const fetchMock = signInAs(users.admin, {
      ...allUsers,
      'GET /api/tasks/t1': { body: { task } },
      'PATCH /api/tasks/t1': { body: { task: { ...task, title: 'Renamed' } } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks/t1/edit');

    const title = await screen.findByLabelText('Title');
    expect(title).toHaveValue('Write onboarding guide');
    expect(screen.getByLabelText('Assign to')).toHaveValue(users.contributor.id);

    await user.clear(title);
    await user.type(title, 'Renamed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Saving opens the details page.
    expect(await screen.findByRole('link', { name: '← Back to tasks' })).toBeInTheDocument();
    expect(requestBody(fetchMock, 'PATCH', '/api/tasks/t1')).toEqual({ title: 'Renamed' });
    // Status is not editable: it follows evidence and reviews.
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument();
  });
});
