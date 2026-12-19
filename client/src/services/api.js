// Empty by default so requests go through the Vite dev proxy.
// Set VITE_API_URL when the API is served from a different origin.
const API_URL = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'proofloop_token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(message, status, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors; // per-field validation messages from the server
  }
}

// AuthContext registers a handler here so an expired or invalid token logs the user out.
let handleUnauthorized = () => {};
export function setUnauthorizedHandler(handler) {
  handleUnauthorized = handler;
}

async function request(path, { method = 'GET', body } = {}) {
  const token = tokenStorage.get();
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check that the API is running.', 0);
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && token) handleUnauthorized();
    throw new ApiError(data.message || `Request failed with status ${res.status}`, res.status, data.errors);
  }
  return data;
}

export const getHealth = () => request('/api/health');

export const register = (details) => request('/api/auth/register', { method: 'POST', body: details });
export const login = (credentials) => request('/api/auth/login', { method: 'POST', body: credentials });
export const getMe = () => request('/api/auth/me');

// Builds "?a=1&b=2" from an object, skipping empty values.
function toQuery(params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  return query ? `?${query}` : '';
}

export const getTasks = (filters) => request(`/api/tasks${toQuery(filters)}`);
export const getMyTasks = (filters) => request(`/api/tasks/my${toQuery(filters)}`);
export const getTask = (id) => request(`/api/tasks/${id}`);
export const createTask = (task) => request('/api/tasks', { method: 'POST', body: task });
export const updateTask = (id, changes) => request(`/api/tasks/${id}`, { method: 'PATCH', body: changes });
export const startTask = (id) =>
  request(`/api/tasks/${id}/status`, { method: 'PATCH', body: { status: 'In Progress' } });
export const deleteTask = (id) => request(`/api/tasks/${id}`, { method: 'DELETE' });

export const getUsers = () => request('/api/users');
export const updateUserRole = (id, role) =>
  request(`/api/users/${id}/role`, { method: 'PATCH', body: { role } });
