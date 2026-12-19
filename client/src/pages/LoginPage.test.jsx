import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp, requestBody, users } from '../test/utils';

const fillAndSubmit = async (user, { email, password }) => {
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
};

describe('Login page', () => {
  it('shows required-field errors and does not call the API', async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    renderApp('/login');

    await fillAndSubmit(user, {});

    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(requestBody(fetchMock, 'POST', '/api/auth/login')).toBeUndefined();
  });

  it('rejects an invalid email format', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/login');

    await fillAndSubmit(user, { email: 'not-an-email', password: 'secret123' });

    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
  });

  it('shows the server error for wrong credentials', async () => {
    mockApi({ 'POST /api/auth/login': { status: 401, body: { message: 'Invalid email or password' } } });
    const user = userEvent.setup();
    renderApp('/login');

    await fillAndSubmit(user, { email: 'cam@example.com', password: 'wrongpass1' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(localStorage.getItem('proofloop_token')).toBeNull();
  });

  it.each([
    ['admin', 'Admin'],
    ['contributor', 'Contributor dashboard'],
    ['reviewer', 'Reviewer dashboard'],
  ])('sends a %s to their dashboard after login', async (role, heading) => {
    const fetchMock = mockApi({
      'POST /api/auth/login': { body: { token: 'jwt-123', user: users[role] } },
      'GET /api/users': { body: { users: [users[role]] } },
    });
    const user = userEvent.setup();
    renderApp('/login');

    await fillAndSubmit(user, { email: users[role].email, password: 'secret123' });

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(localStorage.getItem('proofloop_token')).toBe('jwt-123');
    expect(requestBody(fetchMock, 'POST', '/api/auth/login')).toEqual({
      email: users[role].email,
      password: 'secret123',
    });
  });
});
