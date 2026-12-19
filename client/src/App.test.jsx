import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function mockFetch(response) {
  vi.stubGlobal('fetch', vi.fn(() => response));
}

describe('App', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the heading and a loading state', () => {
    mockFetch(new Promise(() => {}));
    render(<App />);

    expect(screen.getByRole('heading', { name: 'ProofLoop' })).toBeInTheDocument();
    expect(screen.getByText('Checking API status…')).toBeInTheDocument();
  });

  it('shows API and database status from /api/health', async () => {
    mockFetch(
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ status: 'ok', database: 'connected' }),
      })
    );
    render(<App />);

    expect(await screen.findByText('connected')).toBeInTheDocument();
    expect(screen.getByText('ok')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/health');
  });

  it('shows an error when the API is unreachable', async () => {
    mockFetch(Promise.reject(new Error('Failed to fetch')));
    render(<App />);

    expect(await screen.findByText(/API unreachable: Failed to fetch/)).toBeInTheDocument();
  });
});
