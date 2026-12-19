import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp, signInAs, users } from '../test/utils';

const mainNav = () => screen.getByRole('navigation', { name: 'Main' });
const navLabels = () => within(mainNav()).getAllByRole('link').map((link) => link.textContent);

describe('Role-specific navigation', () => {
  it.each([
    ['admin', '/admin', ['Overview', 'Tasks', 'Users'], 'Overview'],
    ['contributor', '/contributor', ['My tasks'], 'My tasks'],
    ['reviewer', '/reviewer', ['Review queue', 'Tasks'], 'Review queue'],
  ])('shows a %s only their own sections, with the current one marked', async (role, path, labels, current) => {
    signInAs(users[role]);
    renderApp(path);

    await screen.findByRole('heading', { level: 1 });
    expect(navLabels()).toEqual(labels);
    expect(within(mainNav()).getByRole('link', { name: current })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText(users[role].name)).toBeInTheDocument();
  });

  it('marks only "Tasks" as current on the admin task list', async () => {
    signInAs(users.admin);
    renderApp('/admin/tasks');

    await screen.findByRole('heading', { name: 'Tasks' });
    expect(within(mainNav()).getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
    expect(within(mainNav()).getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });

  it('moves between sections and updates the page title', async () => {
    signInAs(users.admin, { 'GET /api/users': { body: { users: [users.admin] } } });
    const user = userEvent.setup();
    renderApp('/admin');

    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => expect(document.title).toBe('Overview · ProofLoop'));

    await user.click(within(mainNav()).getByRole('link', { name: 'Users' }));
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Users · ProofLoop'));
  });

  it('shows log in and register links when signed out', async () => {
    mockApi();
    renderApp('/login');

    await screen.findByRole('heading', { name: 'Log in' });
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
  });

  it('sends a signed-in user from the home page to their dashboard', async () => {
    signInAs(users.reviewer);
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Review queue' })).toBeInTheDocument();
  });

  it('has a skip link to the main content', async () => {
    signInAs(users.contributor);
    renderApp('/contributor');

    await screen.findByRole('heading', { name: 'My tasks' });
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(document.getElementById('main')).toBe(screen.getByRole('main'));
  });
});

describe('Mobile menu', () => {
  it('opens with the menu button, lists the sections and closes after navigating', async () => {
    signInAs(users.reviewer);
    const user = userEvent.setup();
    renderApp('/reviewer');
    await screen.findByRole('heading', { name: 'Review queue' });

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
    const menu = document.getElementById('mobile-menu');
    expect(within(menu).getAllByRole('link').map((link) => link.textContent)).toEqual(['Review queue', 'Tasks']);
    expect(within(menu).getByRole('button', { name: 'Log out' })).toBeInTheDocument();

    await user.click(within(menu).getByRole('link', { name: 'Tasks' }));
    expect(await screen.findByRole('heading', { name: 'Tasks in review' })).toBeInTheDocument();
    expect(document.getElementById('mobile-menu')).toBeNull();
  });

  it('logs out from the mobile menu', async () => {
    signInAs(users.contributor);
    const user = userEvent.setup();
    renderApp('/contributor');
    await screen.findByRole('heading', { name: 'My tasks' });

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(within(document.getElementById('mobile-menu')).getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem('proofloop_token')).toBeNull();
  });
});
