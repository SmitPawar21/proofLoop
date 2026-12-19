import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import App from '../App';

export const users = {
  admin: { id: 'a1', name: 'Ada Admin', email: 'ada@example.com', role: 'admin' },
  contributor: { id: 'c1', name: 'Cam Contributor', email: 'cam@example.com', role: 'contributor' },
  reviewer: { id: 'r1', name: 'Rui Reviewer', email: 'rui@example.com', role: 'reviewer' },
};

// Replaces fetch with fake API responses keyed by "METHOD /path".
// Unlisted requests get a 404, so a test only describes what it cares about.
export function mockApi(routes = {}) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const route = routes[`${options.method || 'GET'} ${url}`];
    const { status = 200, body = {} } = route || { status: 404, body: { message: 'Not mocked' } };
    return { ok: status < 400, status, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// Pretends a user is already signed in: a stored token plus a /me response.
export function signInAs(user, extraRoutes = {}) {
  localStorage.setItem('proofloop_token', 'test-token');
  return mockApi({ 'GET /api/auth/me': { body: { user } }, ...extraRoutes });
}

export function renderApp(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>
  );
}

// Body of the first request matching METHOD and path, parsed from JSON.
export function requestBody(fetchMock, method, path) {
  const call = fetchMock.mock.calls.find(([url, options = {}]) => url === path && options.method === method);
  return call && JSON.parse(call[1].body);
}
