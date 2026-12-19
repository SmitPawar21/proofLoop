import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeSubmission, makeTask, renderApp, signInAs, users } from '../test/utils';

const taskRef = { id: 't1', title: 'Write onboarding guide', status: 'In Progress', assignedTo: users.contributor.id };

function openSubmission(user, submission) {
  signInAs(user, { 'GET /api/submissions/s1': { body: { submission: { ...submission, task: taskRef } } } });
  renderApp('/submissions/s1');
  return screen.findByRole('heading', { name: `Submission version ${submission.version}` });
}

describe('Submission details page', () => {
  it('shows an image submission with a preview', async () => {
    await openSubmission(users.reviewer, makeSubmission({
      type: 'image',
      url: 'https://res.cloudinary.com/demo/image/upload/v1/a.png',
      description: 'Homepage screenshot',
      file: { originalName: 'a.png', mimeType: 'image/png', size: 2048 },
    }));

    expect(screen.getByRole('img', { name: 'Evidence version 1' })).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/v1/a.png');
    expect(screen.getByText('Homepage screenshot')).toBeInTheDocument();
    expect(screen.getByText('Pending Review')).toBeInTheDocument();
    expect(screen.getByText('Submitted by').nextElementSibling).toHaveTextContent('Cam Contributor');
    expect(screen.getByText('Type').nextElementSibling).toHaveTextContent('Image');
    expect(screen.getByText(/a\.png · 2 KB/)).toBeInTheDocument();
  });

  it('links to a PDF with its name and size', async () => {
    await openSubmission(users.admin, makeSubmission({
      type: 'pdf',
      url: 'https://res.cloudinary.com/demo/raw/upload/v1/r.pdf',
      file: { originalName: 'report.pdf', mimeType: 'application/pdf', size: 3 * 1024 * 1024 },
    }));

    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    expect(screen.getByText('3.0 MB')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Open PDF (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://res.cloudinary.com/demo/raw/upload/v1/r.pdf');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('opens external links safely', async () => {
    await openSubmission(users.admin, makeSubmission({ url: 'https://github.com/acme/site/pull/42' }));

    expect(screen.getByText('github.com')).toBeInTheDocument();
    expect(screen.getByText('https://github.com/acme/site/pull/42')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Open link (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://github.com/acme/site/pull/42');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('No description.')).toBeInTheDocument();
  });

  it('offers the assigned contributor a resubmission after rejection', async () => {
    await openSubmission(users.contributor, makeSubmission({ status: 'Rejected' }));

    expect(screen.getByRole('link', { name: 'Submit a corrected version' })).toHaveAttribute('href', '/tasks/t1/submit');
  });

  it.each([
    ['an approved submission', users.contributor, 'Approved'],
    ['a reviewer', users.reviewer, 'Rejected'],
  ])('offers no resubmission for %s', async (label, user, status) => {
    await openSubmission(user, makeSubmission({ status }));

    expect(screen.queryByRole('link', { name: 'Submit a corrected version' })).not.toBeInTheDocument();
  });

  it('shows an error for a submission the user cannot see', async () => {
    signInAs(users.contributor, { 'GET /api/submissions/s9': { status: 404, body: { message: 'Submission not found' } } });
    renderApp('/submissions/s9');

    expect(await screen.findByRole('alert')).toHaveTextContent('Submission not found');
  });
});

describe('Evidence on the task page', () => {
  const task = makeTask({ status: 'In Progress' });
  const history = [
    makeSubmission({ id: 's2', version: 2, type: 'pdf', status: 'Rejected' }),
    makeSubmission({ id: 's1', version: 1, status: 'Rejected' }),
  ];

  function openTask(user, submissions) {
    signInAs(user, {
      'GET /api/tasks/t1': { body: { task } },
      'GET /api/tasks/t1/submissions': { body: { submissions } },
    });
    renderApp('/tasks/t1');
    return screen.findByRole('heading', { name: 'Evidence' });
  }

  it('lists every version, newest first, with links', async () => {
    await openTask(users.admin, history);

    const items = within(screen.getByRole('list', { name: 'Submission history' })).getAllByRole('listitem');
    expect(items.map((item) => within(item).getByRole('link').textContent)).toEqual(['Version 2', 'Version 1']);
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/submissions/s2');
    expect(within(items[0]).getByText(/PDF/)).toBeInTheDocument();
    // Admins don't submit evidence.
    expect(screen.queryByRole('link', { name: /Submit/ })).not.toBeInTheDocument();
  });

  it.each([
    [[], 'Submit evidence'],
    [history, 'Submit corrected version'],
  ])('gives the assignee the right submit button', async (submissions, label) => {
    await openTask(users.contributor, submissions);

    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', '/tasks/t1/submit');
  });

  it('explains why the assignee cannot submit while a version is pending', async () => {
    await openTask(users.contributor, [makeSubmission({ status: 'Pending Review' })]);

    expect(await screen.findByText('Your latest submission is awaiting review.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Submit/ })).not.toBeInTheDocument();
  });

  it('shows an empty history', async () => {
    await openTask(users.reviewer, []);
    expect(await screen.findByText('No evidence submitted yet.')).toBeInTheDocument();
  });
});
