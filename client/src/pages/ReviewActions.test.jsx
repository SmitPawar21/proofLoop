import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeSubmission, makeTask, renderApp, requestBody, signInAs, users } from '../test/utils';

const taskRef = { id: 't1', title: 'Write onboarding guide', status: 'In Progress', assignedTo: users.contributor.id };
const reviewerRef = { id: users.reviewer.id, name: users.reviewer.name, email: users.reviewer.email };
const pendingSubmission = makeSubmission({ id: 's2', version: 2, description: 'Fixed the footer', task: taskRef });
const earlier = makeSubmission({
  id: 's1',
  version: 1,
  status: 'Rejected',
  review: { decision: 'Rejected', reason: 'Footer is missing', reviewer: reviewerRef, reviewedAt: new Date().toISOString() },
});

const reviewed = (decision, reason = '') => ({
  ...pendingSubmission,
  status: decision,
  review: { decision, reason, reviewer: reviewerRef, reviewedAt: new Date().toISOString() },
});

// Opens submission s2. `after` is the reviewed submission the API returns once
// the matching approve/reject call is made; later reloads return it too.
async function openAsReviewer(routes = {}, after) {
  let current = pendingSubmission;
  const action = after && (after.status === 'Approved' ? 'approve' : 'reject');
  const fetchMock = signInAs(users.reviewer, {
    'GET /api/submissions/s2': {
      get body() {
        return { submission: current };
      },
    },
    ...(after && {
      [`POST /api/submissions/s2/${action}`]: {
        get body() {
          current = after;
          return { submission: after };
        },
      },
    }),
    'GET /api/tasks/t1/submissions': { body: { submissions: [pendingSubmission, earlier] } },
    ...routes,
  });
  const user = userEvent.setup();
  renderApp('/submissions/s2');
  await screen.findByRole('heading', { name: 'Submission version 2' });
  return { user, fetchMock };
}

const posts = (fetchMock, action) =>
  fetchMock.mock.calls.filter(([url, options]) => url === `/api/submissions/s2/${action}` && options.method === 'POST');

describe('Review details page', () => {
  it('shows the evidence, the description and the earlier versions with their reasons', async () => {
    await openAsReviewer();

    expect(screen.getByRole('link', { name: 'Open link (opens in a new tab)' })).toHaveAttribute('href', 'https://example.com/demo');
    expect(screen.getByText('Fixed the footer')).toBeInTheDocument();
    expect(screen.getByText('Awaiting review.')).toBeInTheDocument();

    const history = await screen.findByRole('list', { name: 'Submission history' });
    expect(within(history).getByRole('link', { name: 'Version 1' })).toBeInTheDocument();
    expect(within(history).getByText('Reason: Footer is missing')).toBeInTheDocument();
  });

  it('approves after confirmation', async () => {
    const { user, fetchMock } = await openAsReviewer({}, reviewed('Approved', 'Nice work'));

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const dialog = screen.getByRole('dialog', { name: 'Approve submission' });
    expect(within(dialog).getByText(/marks the task as completed/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Comment (optional)'), 'Nice work');
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Submission approved.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Approved by Rui Reviewer/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(requestBody(fetchMock, 'POST', '/api/submissions/s2/approve')).toEqual({ reason: 'Nice work' });
  });

  it('does nothing when the approval is cancelled', async () => {
    const { user, fetchMock } = await openAsReviewer();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(posts(fetchMock, 'approve')).toHaveLength(0);
  });

  it('closes the dialog with Escape', async () => {
    const { user } = await openAsReviewer();

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('requires a reason to reject', async () => {
    const { user, fetchMock } = await openAsReviewer();

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    const dialog = screen.getByRole('dialog', { name: 'Reject submission' });
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(within(dialog).getByText('A reason is required to reject a submission')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Reason for rejection'), 'Too short');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(within(dialog).getByText('Explain the rejection in at least 10 characters')).toBeInTheDocument();

    expect(posts(fetchMock, 'reject')).toHaveLength(0);
  });

  it('rejects with a reason and shows it', async () => {
    const reason = 'The mobile layout is still broken';
    const { user, fetchMock } = await openAsReviewer({}, reviewed('Rejected', reason));

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    const dialog = screen.getByRole('dialog', { name: 'Reject submission' });
    await user.type(within(dialog).getByLabelText('Reason for rejection'), reason);
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Submission rejected.');
    expect(screen.getByText(`Reason: ${reason}`)).toBeInTheDocument();
    expect(requestBody(fetchMock, 'POST', '/api/submissions/s2/reject')).toEqual({ reason });
  });

  it('sends only one request when the confirm button is double-clicked', async () => {
    const { user, fetchMock } = await openAsReviewer({}, reviewed('Approved'));

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.dblClick(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));

    await screen.findByRole('status');
    expect(posts(fetchMock, 'approve')).toHaveLength(1);
  });

  it('sends only one request when two submits arrive before React re-renders', async () => {
    const { user, fetchMock } = await openAsReviewer({}, reviewed('Approved'));

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    const form = within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }).closest('form');
    // Both events run inside one act(), so the disabled button can't help here.
    act(() => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    await screen.findByRole('status');
    expect(posts(fetchMock, 'approve')).toHaveLength(1);
  });

  it('explains when another reviewer decided first and shows the latest state', async () => {
    // Getters run on each request: after the 409, the reload sees the other decision.
    let decidedElsewhere = false;
    const { user } = await openAsReviewer({
      'POST /api/submissions/s2/approve': {
        status: 409,
        get body() {
          decidedElsewhere = true;
          return { message: 'This submission has already been rejected' };
        },
      },
      'GET /api/submissions/s2': {
        get body() {
          return { submission: decidedElsewhere ? reviewed('Rejected', 'Rejected by a colleague') : pendingSubmission };
        },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));

    expect(await screen.findByRole('status')).toHaveTextContent('already reviewed');
    expect(await screen.findByText('Reason: Rejected by a colleague')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it.each(['admin', 'contributor'])('shows no review buttons to a %s', async (role) => {
    signInAs(users[role], {
      'GET /api/submissions/s2': { body: { submission: pendingSubmission } },
      'GET /api/tasks/t1/submissions': { body: { submissions: [pendingSubmission] } },
    });
    renderApp('/submissions/s2');

    await screen.findByRole('heading', { name: 'Submission version 2' });
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows no review buttons once a submission is decided', async () => {
    await openAsReviewer({ 'GET /api/submissions/s2': { body: { submission: reviewed('Approved') } } });

    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText(/Approved by Rui Reviewer/)).toBeInTheDocument();
  });
});

describe('Decisions seen by the contributor', () => {
  it('shows the rejection reason on the submission and offers a correction', async () => {
    signInAs(users.contributor, {
      'GET /api/submissions/s1': { body: { submission: { ...earlier, task: taskRef } } },
      'GET /api/tasks/t1/submissions': { body: { submissions: [earlier] } },
    });
    renderApp('/submissions/s1');

    expect(await screen.findByText('Reason: Footer is missing')).toBeInTheDocument();
    expect(screen.getByText(/Rejected by Rui Reviewer/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Submit a corrected version' })).toBeInTheDocument();
  });

  it('shows the latest rejection on the task page', async () => {
    signInAs(users.contributor, {
      'GET /api/tasks/t1': { body: { task: makeTask({ status: 'In Progress' }) } },
      'GET /api/tasks/t1/submissions': { body: { submissions: [earlier] } },
    });
    renderApp('/tasks/t1');

    expect(await screen.findByText(/Rejected by Rui Reviewer/)).toBeInTheDocument();
    expect(screen.getAllByText('Reason: Footer is missing').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Submit corrected version' })).toBeInTheDocument();
  });

  it('shows the reason on the resubmission form', async () => {
    signInAs(users.contributor, {
      'GET /api/tasks/t1': { body: { task: makeTask({ status: 'In Progress' }) } },
      'GET /api/tasks/t1/submissions': { body: { submissions: [earlier] } },
    });
    renderApp('/tasks/t1/submit');

    expect(await screen.findByText('Reason: Footer is missing')).toBeInTheDocument();
  });
});

describe('Completed tasks', () => {
  it('hide the Edit button from admins', async () => {
    signInAs(users.admin, { 'GET /api/tasks/t1': { body: { task: makeTask({ status: 'Completed' }) } } });
    renderApp('/tasks/t1');

    await screen.findByRole('heading', { name: 'Write onboarding guide' });
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });
});
