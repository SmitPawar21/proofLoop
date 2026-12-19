import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTask, renderApp, signInAs, users } from '../test/utils';
import { describeActivity } from './ActivityLog';
import { POLL_INTERVAL_MS } from './NotificationBell';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const calls = (fetchMock, method, path) =>
  fetchMock.mock.calls.filter(([url, options = {}]) => url === path && (options.method || 'GET') === method).length;

const tile = (label) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;

describe('Dashboard statistics', () => {
  it('shows the admin numbers from the API above the task list', async () => {
    signInAs(users.admin, {
      'GET /api/stats': {
        body: {
          role: 'admin',
          stats: { totalTasks: 9, assignedTasks: 3, pendingReviews: 2, approvedSubmissions: 4, rejectedSubmissions: 1, overdueTasks: 5 },
        },
      },
    });
    renderApp('/admin');

    await waitFor(() => expect(tile('Total tasks')).toHaveTextContent('9'));
    expect(tile('Assigned tasks')).toHaveTextContent('3');
    expect(tile('Awaiting review')).toHaveTextContent('2');
    expect(tile('Approved submissions')).toHaveTextContent('4');
    expect(tile('Rejected submissions')).toHaveTextContent('1');
    expect(tile('Overdue tasks')).toHaveTextContent('5');
  });

  it('shows contributors their own five numbers', async () => {
    signInAs(users.contributor, {
      'GET /api/stats': {
        body: { stats: { assignedTasks: 1, inProgressTasks: 2, pendingReviews: 0, approvedSubmissions: 6, rejectedSubmissions: 3 } },
      },
    });
    renderApp('/contributor');

    await waitFor(() => expect(tile('In progress')).toHaveTextContent('2'));
    expect(tile('Approved submissions')).toHaveTextContent('6');
    const labels = [...document.querySelectorAll('dl[aria-label="Statistics"] dt')].map((dt) => dt.textContent);
    expect(labels).toEqual(['Assigned tasks', 'In progress', 'Awaiting review', 'Approved submissions', 'Rejected submissions']);
    expect(screen.queryByText('Overdue tasks')).toBeNull();
  });

  it('shows reviewers the queue size and their own decisions', async () => {
    signInAs(users.reviewer, {
      'GET /api/stats': { body: { stats: { pendingReviews: 7, reviewedSubmissions: 5, approvedSubmissions: 4, rejectedSubmissions: 1 } } },
    });
    renderApp('/reviewer');

    await waitFor(() => expect(tile('Awaiting review')).toHaveTextContent('7'));
    expect(tile('Reviewed by you')).toHaveTextContent('5');
    expect(tile('Approved by you')).toHaveTextContent('4');
    expect(tile('Rejected by you')).toHaveTextContent('1');
  });

  it('reloads the numbers after an admin deletes a task', async () => {
    const fetchMock = signInAs(users.admin, {
      'GET /api/tasks': { body: { tasks: [makeTask()] } },
      'DELETE /api/tasks/t1': { status: 204 },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = userEvent.setup();
    renderApp('/admin');

    await user.click(await screen.findByRole('button', { name: 'Delete Write onboarding guide' }));

    await waitFor(() => expect(calls(fetchMock, 'GET', '/api/stats')).toBe(2));
  });

  it('explains a failure instead of showing zeros', async () => {
    signInAs(users.admin, { 'GET /api/stats': { status: 500, body: { message: 'Database unavailable' } } });
    renderApp('/admin');

    expect(await screen.findByText("Couldn't load statistics: Database unavailable")).toBeInTheDocument();
    expect(screen.queryByText('Total tasks')).toBeNull();
  });
});

describe('Task activity', () => {
  const activity = [
    { id: 'a3', action: 'submission.rejected', actor: { name: 'Rui Reviewer' }, details: { version: 1, reason: 'Blurry' }, createdAt: new Date().toISOString() },
    { id: 'a2', action: 'task.assigned', actor: { name: 'Ada Admin' }, details: { to: { id: 'c1', name: 'Cam Contributor' } }, createdAt: new Date().toISOString() },
    { id: 'a1', action: 'task.created', actor: { name: 'Ada Admin' }, details: {}, createdAt: new Date().toISOString() },
  ];

  it('lists the audit trail on the task page, newest first', async () => {
    signInAs(users.admin, { 'GET /api/tasks/t1': { body: { task: makeTask() } }, 'GET /api/tasks/t1/activity': { body: { activity } } });
    renderApp('/tasks/t1');

    const items = within(await screen.findByRole('list', { name: 'Activity' })).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('p').textContent)).toEqual([
      'Rui Reviewer rejected version 1: Blurry',
      'Ada Admin assigned it to Cam Contributor',
      'Ada Admin created the task',
    ]);
  });

  it('shows an error without hiding the task', async () => {
    signInAs(users.admin, {
      'GET /api/tasks/t1': { body: { task: makeTask() } },
      'GET /api/tasks/t1/activity': { status: 500, body: { message: 'Could not load activity' } },
    });
    renderApp('/tasks/t1');

    expect(await screen.findByText('Could not load activity')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Write onboarding guide' })).toBeInTheDocument();
  });

  it('describes every kind of record', () => {
    const at = (action, details) => describeActivity({ action, details });
    expect(at('task.assigned', { from: { name: 'Cam' }, to: { name: 'Dee' } })).toBe('reassigned it from Cam to Dee');
    expect(at('task.updated', { changes: { title: { from: 'A', to: 'B' }, description: { changed: true } } })).toBe(
      'changed title from "A" to "B", description'
    );
    expect(at('task.started')).toBe('started work');
    expect(at('submission.submitted', { version: 1 })).toBe('submitted evidence (version 1)');
    expect(at('submission.resubmitted', { version: 2 })).toBe('submitted a corrected version (version 2)');
    expect(at('submission.approved', { version: 2 })).toBe('approved version 2');
  });
});

describe('Notifications', () => {
  const notifications = [
    { id: 'n2', type: 'submission.rejected', message: 'Version 1 of "Guide" was rejected: Blurry', task: 't1', submission: 's1', readAt: null, createdAt: new Date().toISOString() },
    { id: 'n1', type: 'task.assigned', message: 'Ada Admin assigned you "Guide"', task: 't1', readAt: '2026-01-01T00:00:00.000Z', createdAt: new Date().toISOString() },
  ];

  const bell = (name = /^Notifications/) => screen.findByRole('button', { name });

  it('shows the unread count in the navbar', async () => {
    signInAs(users.contributor, { 'GET /api/notifications/unread-count': { body: { unreadCount: 3 } } });
    renderApp('/contributor');

    expect(await bell('Notifications, 3 unread')).toHaveTextContent('3');
  });

  it('shows no count when everything is read, and no bell when signed out', async () => {
    signInAs(users.contributor);
    const { unmount } = renderApp('/contributor');
    expect(await bell('Notifications')).toHaveTextContent(/^Notifications$/);
    unmount();

    localStorage.clear();
    renderApp('/login');
    await screen.findByRole('heading', { name: /log in/i });
    expect(screen.queryByRole('button', { name: /^Notifications/ })).toBeNull();
  });

  it('opens a panel listing notifications, unread first', async () => {
    signInAs(users.contributor, {
      'GET /api/notifications/unread-count': { body: { unreadCount: 1 } },
      'GET /api/notifications': { body: { notifications, unreadCount: 1 } },
    });
    const user = userEvent.setup();
    renderApp('/contributor');

    await user.click(await bell('Notifications, 1 unread'));

    const panel = await screen.findByRole('dialog', { name: 'Notifications' });
    const buttons = await within(panel).findAllByRole('button', { name: /Guide/ });
    expect(buttons[0]).toHaveTextContent('Unread: Version 1 of "Guide" was rejected: Blurry');
    expect(buttons[1]).not.toHaveTextContent('Unread');
  });

  it('marks a notification read when opened and goes to the related page', async () => {
    const fetchMock = signInAs(users.contributor, {
      'GET /api/notifications/unread-count': { body: { unreadCount: 1 } },
      'GET /api/notifications': { body: { notifications, unreadCount: 1 } },
      'PATCH /api/notifications/n2/read': { body: { notification: { ...notifications[0], readAt: new Date().toISOString() }, unreadCount: 0 } },
      'GET /api/submissions/s1': { status: 404, body: { message: 'Submission not found' } },
    });
    const user = userEvent.setup();
    renderApp('/contributor');

    await user.click(await bell('Notifications, 1 unread'));
    await user.click(await screen.findByRole('button', { name: /was rejected/ }));

    expect(calls(fetchMock, 'PATCH', '/api/notifications/n2/read')).toBe(1);
    await waitFor(() => expect(calls(fetchMock, 'GET', '/api/submissions/s1')).toBe(1)); // navigated to /submissions/s1
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await bell('Notifications')).toBeInTheDocument();
  });

  it('does not mark an already-read notification again', async () => {
    const fetchMock = signInAs(users.contributor, {
      'GET /api/notifications': { body: { notifications, unreadCount: 1 } },
      'GET /api/tasks/t1': { body: { task: makeTask() } },
    });
    const user = userEvent.setup();
    renderApp('/contributor');

    await user.click(await bell());
    await user.click(await screen.findByRole('button', { name: /assigned you/ }));

    expect(await screen.findByRole('heading', { name: 'Write onboarding guide' })).toBeInTheDocument(); // /tasks/t1
    expect(calls(fetchMock, 'PATCH', '/api/notifications/n1/read')).toBe(0);
  });

  it('marks all as read', async () => {
    const fetchMock = signInAs(users.contributor, {
      'GET /api/notifications/unread-count': { body: { unreadCount: 1 } },
      'GET /api/notifications': { body: { notifications, unreadCount: 1 } },
      'PATCH /api/notifications/read-all': { body: { updated: 1, unreadCount: 0 } },
    });
    const user = userEvent.setup();
    renderApp('/contributor');

    await user.click(await bell('Notifications, 1 unread'));
    await user.click(await screen.findByRole('button', { name: 'Mark all as read' }));

    expect(calls(fetchMock, 'PATCH', '/api/notifications/read-all')).toBe(1);
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByText('Unread:', { exact: false })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull();
  });

  it('shows an error in the panel if the list fails to load', async () => {
    signInAs(users.contributor, { 'GET /api/notifications': { status: 500, body: { message: 'Server error' } } });
    const user = userEvent.setup();
    renderApp('/contributor');

    await user.click(await bell());

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('Server error');
  });

  it('polls the unread count and refreshes it on window focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = signInAs(users.contributor);
    renderApp('/contributor');
    await bell();
    const count = () => calls(fetchMock, 'GET', '/api/notifications/unread-count');
    await waitFor(() => expect(count()).toBe(1)); // the first load on mount
    const start = count();

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(count()).toBe(start + 1);

    act(() => window.dispatchEvent(new Event('focus')));
    expect(count()).toBe(start + 2);
  });
});
