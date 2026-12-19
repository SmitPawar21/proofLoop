import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp, signInAs, users } from '../test/utils';

describe('Protected routes', () => {
  it.each(['/admin', '/contributor', '/reviewer'])('sends a signed-out visitor from %s to login', async (path) => {
    const fetchMock = mockApi();
    renderApp(path);

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/auth/me', expect.anything());
  });

  it('shows a page to a user with the right role', async () => {
    signInAs(users.reviewer);
    renderApp('/reviewer');

    expect(await screen.findByRole('heading', { name: 'Reviewer dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Welcome, Rui Reviewer.')).toBeInTheDocument();
  });

  it('redirects a user with the wrong role to their own dashboard', async () => {
    signInAs(users.contributor);
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Contributor dashboard' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('lets an admin open the admin page', async () => {
    signInAs(users.admin, { 'GET /api/users': { body: { users: [users.admin, users.contributor] } } });
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Admin' })).toBeInTheDocument();
    expect(await screen.findByText('cam@example.com')).toBeInTheDocument();
    // An admin cannot change their own role from the UI.
    expect(screen.getByLabelText('Role for ada@example.com')).toBeDisabled();
  });

  it('clears an invalid or expired stored token and shows login', async () => {
    localStorage.setItem('proofloop_token', 'expired-token');
    mockApi({ 'GET /api/auth/me': { status: 401, body: { message: 'Session expired. Please log in again' } } });
    renderApp('/contributor');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem('proofloop_token')).toBeNull();
  });

  it('returns the user to the page they wanted after logging in', async () => {
    mockApi({ 'POST /api/auth/login': { body: { token: 't', user: users.reviewer } } });
    const user = userEvent.setup();
    renderApp('/reviewer');

    await user.type(await screen.findByLabelText('Email'), users.reviewer.email);
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Reviewer dashboard' })).toBeInTheDocument();
  });

  it('sends a signed-in user away from the login page', async () => {
    signInAs(users.admin, { 'GET /api/users': { body: { users: [] } } });
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Admin' })).toBeInTheDocument();
  });
});
