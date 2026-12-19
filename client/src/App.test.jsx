import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp } from './test/utils';

describe('Home page', () => {
  it('renders the heading and a loading state', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    renderApp('/');

    expect(screen.getByRole('heading', { name: 'ProofLoop' })).toBeInTheDocument();
    expect(screen.getByText('Checking API status…')).toBeInTheDocument();
  });

  it('shows API and database status from /api/health', async () => {
    const fetchMock = mockApi({ 'GET /api/health': { body: { status: 'ok', database: 'connected' } } });
    renderApp('/');

    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.objectContaining({ method: 'GET' }));
  });

  it('shows an error when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    renderApp('/');

    expect(await screen.findByText(/API unreachable: Cannot reach the server/)).toBeInTheDocument();
  });
});
