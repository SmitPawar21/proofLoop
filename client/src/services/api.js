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
  return handleResponse(res.status, data, token);
}

// Shared by fetch and XHR requests: returns the data or throws an ApiError.
function handleResponse(status, data, token) {
  if (status >= 200 && status < 300) return data;
  if (status === 401 && token) handleUnauthorized();
  throw new ApiError(data.message || `Request failed with status ${status}`, status, data.errors);
}

// fetch() can't report upload progress, so file uploads use XMLHttpRequest.
// onProgress receives a percentage from 0 to 100.
function upload(path, formData, onProgress) {
  const token = tokenStorage.get();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON error page (e.g. from a proxy)
      }
      try {
        resolve(handleResponse(xhr.status, data, token));
      } catch (err) {
        reject(err);
      }
    };
    xhr.onerror = () => reject(new ApiError('Upload failed: could not reach the server. Check your connection and try again.', 0));
    xhr.send(formData);
  });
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

export const getSubmissions = (taskId) => request(`/api/tasks/${taskId}/submissions`);
export const getSubmission = (id) => request(`/api/submissions/${id}`);
export const submitEvidence = (taskId, formData, onProgress) =>
  upload(`/api/tasks/${taskId}/submissions`, formData, onProgress);

export const getReviewQueue = () => request('/api/reviews/queue');
export const getReviewHistory = (decision) => request(`/api/reviews/history${toQuery({ decision })}`);
export const approveSubmission = (id, reason) =>
  request(`/api/submissions/${id}/approve`, { method: 'POST', body: { reason } });
export const rejectSubmission = (id, reason) =>
  request(`/api/submissions/${id}/reject`, { method: 'POST', body: { reason } });

export const getUsers = () => request('/api/users');
export const updateUserRole = (id, role) =>
  request(`/api/users/${id}/role`, { method: 'PATCH', body: { role } });

export const getTaskActivity = (taskId) => request(`/api/tasks/${taskId}/activity`);
export const getStats = () => request('/api/stats');

export const getNotifications = () => request('/api/notifications');
export const getUnreadCount = () => request('/api/notifications/unread-count');
export const markNotificationRead = (id) => request(`/api/notifications/${id}/read`, { method: 'PATCH' });
export const markAllNotificationsRead = () => request('/api/notifications/read-all', { method: 'PATCH' });
export const getRecentActivity = (limit) => request(`/api/activity${toQuery({ limit })}`);
