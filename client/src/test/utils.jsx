import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import App from '../App';

export const users = {
  admin: { id: 'a1', name: 'Ada Admin', email: 'ada@example.com', role: 'admin' },
  contributor: { id: 'c1', name: 'Cam Contributor', email: 'cam@example.com', role: 'contributor' },
  reviewer: { id: 'r1', name: 'Rui Reviewer', email: 'rui@example.com', role: 'reviewer' },
};

const DAY = 24 * 60 * 60 * 1000;

export function makeTask(overrides = {}) {
  return {
    id: 't1',
    title: 'Write onboarding guide',
    description: 'Cover setup and tooling.',
    assignedTo: { id: users.contributor.id, name: users.contributor.name, email: users.contributor.email, role: 'contributor' },
    createdBy: { id: users.admin.id, name: users.admin.name, email: users.admin.email },
    priority: 'High',
    status: 'Assigned',
    deadline: new Date(Date.now() + 7 * DAY).toISOString(),
    createdAt: new Date(Date.now() - DAY).toISOString(),
    updatedAt: new Date(Date.now() - DAY).toISOString(),
    ...overrides,
  };
}

// Replaces fetch with fake API responses keyed by "METHOD /path".
// Task lists default to empty. Other unlisted requests get a 404,
// so a test only describes what it cares about.
export function mockApi(routes = {}) {
  routes = {
    'GET /api/tasks': { body: { tasks: [] } },
    'GET /api/tasks/my': { body: { tasks: [] } },
    ...routes,
  };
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
