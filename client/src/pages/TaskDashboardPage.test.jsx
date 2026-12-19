import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTask, renderApp, signInAs, users } from '../test/utils';

const tasks = [
  makeTask({ id: 't1', title: 'Fix login bug', status: 'In Progress' }),
  makeTask({ id: 't2', title: 'Old report', status: 'Assigned', deadline: '2020-01-01T10:00:00.000Z' }),
];

const calledUrls = (fetchMock) => fetchMock.mock.calls.map(([url]) => url);

afterEach(() => vi.restoreAllMocks());

describe('Admin task dashboard', () => {
  it('lists every task with assignee, status and overdue indicators', async () => {
    signInAs(users.admin, { 'GET /api/tasks': { body: { tasks } } });
    renderApp('/admin/tasks');

    const row = (await screen.findByRole('link', { name: 'Fix login bug' })).closest('tr');
    expect(within(row).getByText('Cam Contributor')).toBeInTheDocument();
    expect(within(row).getByText('In Progress')).toBeInTheDocument();
    expect(within(row).queryByText('Overdue')).not.toBeInTheDocument();

    const oldRow = screen.getByRole('link', { name: 'Old report' }).closest('tr');
    expect(within(oldRow).getByText('Overdue')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'New task' })).toHaveAttribute('href', '/admin/tasks/new');
    expect(screen.getByRole('link', { name: 'Edit Fix login bug' })).toHaveAttribute('href', '/admin/tasks/t1/edit');
  });

  it('sends the status and priority filters to the API', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks?status=In+Progress': { body: { tasks: [tasks[0]] } },
      'GET /api/tasks?status=In+Progress&priority=High': { body: { tasks: [] } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks');
    await screen.findByText('No tasks yet.');

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'In Progress');
    expect(await screen.findByRole('link', { name: 'Fix login bug' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by priority'), 'High');
    expect(await screen.findByText('No tasks match these filters.')).toBeInTheDocument();
    expect(calledUrls(fetchMock)).toContain('/api/tasks?status=In+Progress&priority=High');
  });

  it('searches once the user stops typing', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks?search=login': { body: { tasks: [tasks[0]] } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks');
    await screen.findByText('No tasks yet.');

    await user.type(screen.getByLabelText('Search tasks'), 'login');

    expect(await screen.findByRole('link', { name: 'Fix login bug' })).toBeInTheDocument();
    // Debounced: one request for the full word, none for "l", "lo", ...
    const searches = calledUrls(fetchMock).filter((url) => url.includes('search='));
    expect(searches).toEqual(['/api/tasks?search=login']);
  });

  it('deletes a task only after confirming in a dialog', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks': { body: { tasks } },
      'DELETE /api/tasks/t1': { status: 204 },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks');
    const deleted = () => fetchMock.mock.calls.some(([url, o = {}]) => url === '/api/tasks/t1' && o.method === 'DELETE');

    const deleteButton = await screen.findByRole('button', { name: 'Delete Fix login bug' });
    await user.click(deleteButton);
    const dialog = screen.getByRole('dialog', { name: 'Delete task?' });
    expect(dialog).toHaveTextContent('"Fix login bug" and all of its evidence will be permanently deleted');
    // The safe choice has focus, so Enter doesn't delete by accident.
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleteButton).toHaveFocus(); // focus goes back to where it was
    expect(deleted()).toBe(false);

    await user.click(deleteButton);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(deleted()).toBe(false);

    await user.click(deleteButton);
    await user.click(screen.getByRole('button', { name: 'Delete task' }));
    expect(deleted()).toBe(true);
    expect(await screen.findByRole('status')).toHaveTextContent('Deleted "Fix login bug".');
    expect(screen.queryByRole('link', { name: 'Fix login bug' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Old report' })).toBeInTheDocument();
  });

  it('keeps the dialog open and shows the error when deleting fails', async () => {
    signInAs(users.admin, {
      'GET /api/tasks': { body: { tasks } },
      'DELETE /api/tasks/t1': { status: 500, body: { message: 'Database unavailable' } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks');

    await user.click(await screen.findByRole('button', { name: 'Delete Fix login bug' }));
    await user.click(screen.getByRole('button', { name: 'Delete task' }));

    const dialog = screen.getByRole('dialog', { name: 'Delete task?' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.getByRole('link', { name: 'Fix login bug' })).toBeInTheDocument();
  });
});

describe('Contributor task dashboard', () => {
  it('loads /api/tasks/my without admin controls', async () => {
    const fetchMock = signInAs(users.contributor, { 'GET /api/tasks/my': { body: { tasks: [tasks[0]] } } });
    renderApp('/contributor');

    expect(await screen.findByRole('link', { name: 'Fix login bug' })).toBeInTheDocument();
    expect(calledUrls(fetchMock)).toContain('/api/tasks/my');
    expect(calledUrls(fetchMock)).not.toContain('/api/tasks');
    expect(screen.queryByRole('link', { name: 'New task' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Assigned to')).not.toBeInTheDocument();
  });

  it('shows the API error if loading fails', async () => {
    signInAs(users.contributor, { 'GET /api/tasks/my': { status: 500, body: { message: 'Database unavailable' } } });
    renderApp('/contributor');

    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
  });
});

describe('Reviewer task dashboard', () => {
  it('only offers statuses reviewers can see', async () => {
    signInAs(users.reviewer);
    renderApp('/reviewer/tasks');
    await screen.findByText('No tasks yet.');

    const options = within(screen.getByLabelText('Filter by status')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['All statuses', 'In Progress', 'Completed']);
  });
});
