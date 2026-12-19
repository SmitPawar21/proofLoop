import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeSubmission, makeTask, mockApi, renderApp, signInAs, users } from '../test/utils';

const taskRef = { id: 't1', title: 'Write onboarding guide', status: 'In Progress', assignedTo: users.contributor.id };

// A pending submission s2. After an approve or reject call the API returns `after`.
async function openReview(after) {
  let current = makeSubmission({ id: 's2', version: 2, task: taskRef });
  const action = after?.status === 'Approved' ? 'approve' : 'reject';
  signInAs(users.reviewer, {
    'GET /api/submissions/s2': {
      get body() {
        return { submission: current };
      },
    },
    [`POST /api/submissions/s2/${action}`]: {
      get body() {
        current = after;
        return { submission: after };
      },
    },
  });
  const user = userEvent.setup();
  renderApp('/submissions/s2');
  await screen.findByRole('heading', { name: 'Submission version 2' });
  return user;
}

describe('Form validation feedback', () => {
  it('moves focus to the first invalid login field', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Log in' }));
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email is required');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByLabelText('Password')).toHaveFocus();
  });

  it('links the password rules to the field on the register form', async () => {
    mockApi();
    renderApp('/register');

    expect(await screen.findByLabelText('Password')).toHaveAccessibleDescription('At least 8 characters, with a letter and a number.');
  });

  it('focuses the first missing field on the task form and shows each contributor\'s open tasks', async () => {
    signInAs(users.admin, {
      'GET /api/users': { body: { users: [users.admin, users.contributor] } },
      'GET /api/tasks': { body: { tasks: [makeTask(), makeTask({ id: 't2' }), makeTask({ id: 't3', status: 'Completed' })] } },
    });
    const user = userEvent.setup();
    renderApp('/admin/tasks/new');

    const select = await screen.findByLabelText('Assign to');
    expect(await within(select).findByRole('option', { name: 'Cam Contributor (cam@example.com) · 2 open' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Description'), 'Something');
    await user.click(screen.getByRole('button', { name: 'Create task' }));
    expect(screen.getByLabelText('Title')).toHaveFocus();
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Review dialogs', () => {
  it('focuses the reason, keeps focus inside, and returns it on Escape', async () => {
    const user = await openReview();
    const rejectButton = screen.getByRole('button', { name: 'Reject' });

    await user.click(rejectButton);
    const dialog = screen.getByRole('dialog', { name: 'Reject submission' });
    expect(dialog).toHaveAccessibleDescription('The contributor will see your reason and can submit a corrected version.');
    const reason = within(dialog).getByLabelText('Reason for rejection');
    expect(reason).toHaveFocus();

    // Tab cycles through the reason, Cancel and Reject, then back to the reason.
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Reject' })).toHaveFocus();
    await user.tab();
    expect(reason).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('button', { name: 'Reject' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rejectButton).toHaveFocus();
  });

  it('keeps focus on the reason when it is missing', async () => {
    const user = await openReview();

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reject' }));

    const reason = screen.getByLabelText('Reason for rejection');
    expect(reason).toHaveFocus();
    expect(reason).toHaveAttribute('aria-invalid', 'true');
    expect(reason).toHaveAccessibleDescription(/A reason is required to reject a submission/);
  });

  it('closes when clicking outside the dialog', async () => {
    const user = await openReview();

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('dialog').parentElement);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirms an approval with a way back to the queue', async () => {
    const approved = makeSubmission({
      id: 's2', version: 2, task: taskRef, status: 'Approved',
      review: { decision: 'Approved', reason: '', reviewer: users.reviewer, reviewedAt: new Date().toISOString() },
    });
    const user = await openReview(approved);

    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));

    const status = await screen.findByText('Submission approved.');
    const alert = status.closest('[role="status"]');
    expect(within(alert).getByRole('link', { name: 'Back to the review queue' })).toHaveAttribute('href', '/reviewer');
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

describe('Review tabs', () => {
  it('switches tabs with the arrow keys', async () => {
    signInAs(users.reviewer);
    const user = userEvent.setup();
    renderApp('/reviewer');

    const pending = await screen.findByRole('tab', { name: 'Awaiting review' });
    expect(pending).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Review history' })).toHaveAttribute('tabindex', '-1');

    pending.focus();
    await user.keyboard('{ArrowRight}');
    const history = screen.getByRole('tab', { name: 'Review history' });
    expect(history).toHaveAttribute('aria-selected', 'true');
    expect(history).toHaveFocus();
    expect(await screen.findByText('No review decisions yet.')).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Awaiting review' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Awaiting review');
  });
});

describe('Notifications panel', () => {
  it('closes on Escape and returns focus to the bell', async () => {
    signInAs(users.contributor);
    const user = userEvent.setup();
    renderApp('/contributor');

    const bell = await screen.findByRole('button', { name: 'Notifications' });
    await user.click(bell);
    expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(bell).toHaveFocus();
  });
});
