import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTask, renderApp, requestBody, signInAs, users } from '../test/utils';

const task = makeTask();

afterEach(() => vi.restoreAllMocks());

describe('Task details page', () => {
  it('shows the task with its status, priority and people', async () => {
    signInAs(users.admin, { 'GET /api/tasks/t1': { body: { task } } });
    renderApp('/tasks/t1');

    expect(await screen.findByRole('heading', { name: 'Write onboarding guide' })).toBeInTheDocument();
    expect(screen.getByText('Cover setup and tooling.')).toBeInTheDocument();
    expect(screen.getByText('Assigned')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('Cam Contributor (cam@example.com)')).toBeInTheDocument();
    expect(screen.getByText('Ada Admin', { selector: 'dd' })).toBeInTheDocument();
  });

  it('gives admins edit and delete, and deletes after confirmation', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks/t1': { body: { task } },
      'DELETE /api/tasks/t1': { status: 204 },
    });
    const user = userEvent.setup();
    renderApp('/tasks/t1');

    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/tasks/t1/edit');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete task?' })).getByRole('button', { name: 'Delete task' }));

    // Back on the task list, with a confirmation.
    expect(await screen.findByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByText('Deleted "Write onboarding guide".')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/t1', expect.objectContaining({ method: 'DELETE' }));
  });

  it('lets the contributor start an assigned task but not edit it', async () => {
    const fetchMock = signInAs(users.contributor, {
      'GET /api/tasks/t1': { body: { task } },
      'PATCH /api/tasks/t1/status': { body: { task: { ...task, status: 'In Progress' } } },
    });
    const user = userEvent.setup();
    renderApp('/tasks/t1');

    await screen.findByRole('heading', { name: 'Write onboarding guide' });
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start task' }));

    expect(await screen.findByText('In Progress')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start task' })).not.toBeInTheDocument();
    expect(requestBody(fetchMock, 'PATCH', '/api/tasks/t1/status')).toEqual({ status: 'In Progress' });
  });

  it('shows a reviewer the task read-only', async () => {
    signInAs(users.reviewer, { 'GET /api/tasks/t1': { body: { task: { ...task, status: 'In Progress' } } } });
    renderApp('/tasks/t1');

    await screen.findByRole('heading', { name: 'Write onboarding guide' });
    // No Start, Edit, Delete or Submit controls in the page itself (the navbar has its own buttons).
    expect(within(screen.getByRole('main')).queryAllByRole('button')).toHaveLength(0);
    expect(within(screen.getByRole('main')).queryByRole('link', { name: /submit|edit/i })).toBeNull();
  });

  it('shows "Task not found" for a task the user cannot see', async () => {
    signInAs(users.contributor, { 'GET /api/tasks/t9': { status: 404, body: { message: 'Task not found' } } });
    renderApp('/tasks/t9');

    expect(await screen.findByRole('alert')).toHaveTextContent('Task not found');
    expect(screen.getByRole('link', { name: 'Back to tasks' })).toHaveAttribute('href', '/contributor');
  });

  it('requires login', async () => {
    signInAs(users.contributor);
    localStorage.clear();
    renderApp('/tasks/t1');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});
