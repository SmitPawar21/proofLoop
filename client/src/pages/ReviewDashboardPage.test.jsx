import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeSubmission, renderApp, signInAs, users } from '../test/utils';

const reviewer = { id: users.reviewer.id, name: users.reviewer.name, email: users.reviewer.email };
const taskRef = (title) => ({ id: 't1', title, status: 'In Progress', assignedTo: users.contributor.id });

const pending = [
  makeSubmission({ id: 's1', version: 2, type: 'pdf', task: taskRef('Ship landing page') }),
  makeSubmission({ id: 's2', version: 1, task: taskRef('Write docs') }),
];

const decided = [
  makeSubmission({
    id: 's3',
    status: 'Approved',
    task: taskRef('Fix login bug'),
    review: { decision: 'Approved', reason: '', reviewer, reviewedAt: new Date().toISOString() },
  }),
  makeSubmission({
    id: 's4',
    status: 'Rejected',
    task: taskRef('Design logo'),
    review: { decision: 'Rejected', reason: 'Wrong colours used', reviewer, reviewedAt: new Date().toISOString() },
  }),
];

describe('Reviewer dashboard', () => {
  it('lists submissions awaiting review with links to review them', async () => {
    signInAs(users.reviewer, { 'GET /api/reviews/queue': { body: { submissions: pending } } });
    renderApp('/reviewer');

    const list = await screen.findByRole('list', { name: 'Awaiting review' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole('link', { name: 'Ship landing page' })).toHaveAttribute('href', '/submissions/s1');
    expect(within(items[0]).getByText('Version 2 · PDF · by Cam Contributor')).toBeInTheDocument();
    expect(within(items[0]).getByText('Pending Review')).toBeInTheDocument();
  });

  it('shows an empty queue', async () => {
    signInAs(users.reviewer);
    renderApp('/reviewer');

    expect(await screen.findByText('Nothing is waiting for review.')).toBeInTheDocument();
  });

  it('shows past decisions and filters them', async () => {
    const fetchMock = signInAs(users.reviewer, {
      'GET /api/reviews/history': { body: { submissions: decided } },
      'GET /api/reviews/history?decision=Rejected': { body: { submissions: [decided[1]] } },
    });
    const user = userEvent.setup();
    renderApp('/reviewer');

    await user.click(await screen.findByRole('tab', { name: 'Review history' }));
    const list = await screen.findByRole('list', { name: 'Review history' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getAllByText(/by Rui Reviewer on/)).toHaveLength(2);

    await user.selectOptions(screen.getByLabelText('Filter by decision'), 'Rejected');
    expect(await screen.findByRole('link', { name: 'Design logo' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fix login bug' })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/reviews/history?decision=Rejected');
  });

  it('opens straight on the history tab from ?tab=history', async () => {
    signInAs(users.reviewer, { 'GET /api/reviews/history': { body: { submissions: decided } } });
    renderApp('/reviewer?tab=history');

    expect(await screen.findByRole('tab', { name: 'Review history' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('link', { name: 'Design logo' })).toBeInTheDocument();
  });

  it.each(['contributor', 'admin'])('is only for reviewers (a %s is redirected)', async (role) => {
    signInAs(users[role]);
    renderApp('/reviewer');

    expect(await screen.findByRole('heading', { name: role === 'admin' ? 'Overview' : 'My tasks' })).toBeInTheDocument();
  });
});
