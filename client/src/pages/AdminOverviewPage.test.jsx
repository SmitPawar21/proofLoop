import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeTask, renderApp, signInAs, users } from '../test/utils';
import { tasksNeedingAttention, workloadByContributor } from './AdminOverviewPage';

const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();
const dee = { id: 'c2', name: 'Dee Contributor', email: 'dee@example.com', role: 'contributor' };

const tasks = [
  makeTask({ id: 't1', title: 'Overdue report', deadline: at(-2), status: 'In Progress' }),
  makeTask({ id: 't2', title: 'Due tomorrow', deadline: at(1), assignedTo: dee }),
  makeTask({ id: 't3', title: 'Due next month', deadline: at(30) }),
  makeTask({ id: 't4', title: 'Finished late', deadline: at(-5), status: 'Completed' }),
];

const activity = [
  { id: 'a2', action: 'submission.approved', actor: { name: 'Rui Reviewer' }, task: { id: 't1', title: 'Overdue report' }, details: { version: 2 }, createdAt: new Date().toISOString() },
  { id: 'a1', action: 'task.deleted', actor: { name: 'Ada Admin' }, task: null, details: { title: 'Old idea' }, createdAt: new Date().toISOString() },
];

describe('Admin overview', () => {
  it('shows the statistics, urgent tasks, workload and recent activity', async () => {
    signInAs(users.admin, {
      'GET /api/stats': { body: { stats: { totalTasks: 4, overdueTasks: 1 } } },
      'GET /api/tasks': { body: { tasks } },
      'GET /api/activity?limit=12': { body: { activity } },
    });
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Total tasks', { selector: 'dt' }).nextElementSibling).toHaveTextContent('4'));

    // Overdue first, then due soon; completed and far-off tasks are left out.
    const urgent = await screen.findByRole('list', { name: 'Tasks needing attention' });
    expect(within(urgent).getAllByRole('link').map((link) => link.textContent)).toEqual(['Overdue report', 'Due tomorrow']);
    expect(within(urgent).getByText('Overdue')).toBeInTheDocument();

    const workload = screen.getByRole('table', { name: 'Open tasks per contributor' });
    const rows = within(workload).getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows).toEqual(['Cam Contributor21', 'Dee Contributor10']);

    const feed = await screen.findByRole('list', { name: 'Recent activity' });
    const entries = within(feed).getAllByRole('listitem');
    expect(entries[0]).toHaveTextContent('Rui Reviewer approved version 2');
    expect(within(entries[0]).getByRole('link', { name: 'Overdue report' })).toHaveAttribute('href', '/tasks/t1');
    expect(entries[1]).toHaveTextContent('Ada Admin deleted the task');
    expect(entries[1]).toHaveTextContent('Old idea (deleted)');

    expect(screen.getByRole('link', { name: 'New task' })).toHaveAttribute('href', '/admin/tasks/new');
  });

  it('shows empty states when there is nothing to report', async () => {
    signInAs(users.admin, { 'GET /api/activity?limit=12': { body: { activity: [] } } });
    renderApp('/admin');

    expect(await screen.findByText('Nothing urgent.')).toBeInTheDocument();
    expect(screen.getByText('No open tasks.')).toBeInTheDocument();
    expect(await screen.findByText('No activity yet.')).toBeInTheDocument();
  });

  it('keeps the rest of the page when one section fails, and retries it', async () => {
    let fail = true;
    const fetchMock = signInAs(users.admin, { 'GET /api/tasks': { body: { tasks } } });
    const original = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (url, options) => {
      if (url === '/api/activity?limit=12') {
        return fail
          ? { ok: false, status: 500, json: async () => ({ message: 'Activity is unavailable' }) }
          : { ok: true, status: 200, json: async () => ({ activity }) };
      }
      return original(url, options);
    });
    const user = userEvent.setup();
    renderApp('/admin');

    expect(await screen.findByText('Activity is unavailable')).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Tasks needing attention' })).toBeInTheDocument();

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Recent activity' })).toBeInTheDocument();
    expect(screen.queryByText('Activity is unavailable')).toBeNull();
  });

  it('works out urgency and workload from the task list', () => {
    expect(tasksNeedingAttention(tasks).map((task) => task.id)).toEqual(['t1', 't2']);
    expect(workloadByContributor(tasks).map(({ name, open, overdue }) => [name, open, overdue])).toEqual([
      ['Cam Contributor', 2, 1],
      ['Dee Contributor', 1, 0],
    ]);
  });
});
