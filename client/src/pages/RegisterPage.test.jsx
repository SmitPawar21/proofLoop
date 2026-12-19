import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp, requestBody, users } from '../test/utils';

async function fillForm(user, values) {
  const labels = { name: 'Name', email: 'Email', password: 'Password', confirmPassword: 'Confirm password' };
  for (const [field, value] of Object.entries(values)) {
    if (value) await user.type(screen.getByLabelText(labels[field]), value);
  }
  await user.click(screen.getByRole('button', { name: 'Register' }));
}

const valid = { name: 'Cam Contributor', email: 'cam@example.com', password: 'secret123', confirmPassword: 'secret123' };

describe('Register page', () => {
  it('shows an error for every invalid field and does not call the API', async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    renderApp('/register');

    await fillForm(user, { name: 'A', email: 'bad@', password: 'short', confirmPassword: 'other' });

    expect(screen.getByText('Name must be between 2 and 50 characters')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(requestBody(fetchMock, 'POST', '/api/auth/register')).toBeUndefined();
  });

  it('requires a letter and a number in the password', async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp('/register');

    await fillForm(user, { ...valid, password: 'onlyletters', confirmPassword: 'onlyletters' });

    expect(screen.getByText('Password must contain at least one letter and one number')).toBeInTheDocument();
  });

  it('shows the duplicate-email error from the server next to the field', async () => {
    mockApi({
      'POST /api/auth/register': {
        status: 409,
        body: {
          message: 'An account with this email already exists',
          errors: { email: 'An account with this email already exists' },
        },
      },
    });
    const user = userEvent.setup();
    renderApp('/register');

    await fillForm(user, valid);

    expect(await screen.findByRole('alert')).toHaveTextContent('An account with this email already exists');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('registers without sending a role and opens the contributor dashboard', async () => {
    const fetchMock = mockApi({
      'POST /api/auth/register': { status: 201, body: { token: 'jwt-new', user: users.contributor } },
    });
    const user = userEvent.setup();
    renderApp('/register');

    await fillForm(user, valid);

    expect(await screen.findByRole('heading', { name: 'Contributor dashboard' })).toBeInTheDocument();
    expect(localStorage.getItem('proofloop_token')).toBe('jwt-new');
    expect(requestBody(fetchMock, 'POST', '/api/auth/register')).toEqual({
      name: 'Cam Contributor',
      email: 'cam@example.com',
      password: 'secret123',
    });
  });
});
