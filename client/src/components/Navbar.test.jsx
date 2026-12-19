import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, signInAs, users } from '../test/utils';

describe('Logout', () => {
  it('clears the token, goes to login and blocks protected pages', async () => {
    signInAs(users.contributor);
    const user = userEvent.setup();
    renderApp('/contributor');

    await screen.findByRole('heading', { name: 'Contributor dashboard' });
    expect(screen.getByText('Cam Contributor')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem('proofloop_token')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    expect(screen.queryByText('Cam Contributor')).not.toBeInTheDocument();
  });
});
