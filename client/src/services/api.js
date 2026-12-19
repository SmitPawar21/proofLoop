// Empty by default so requests go through the Vite dev proxy.
// Set VITE_API_URL when the API is served from a different origin.
const API_URL = import.meta.env.VITE_API_URL || '';

async function request(path) {
  const res = await fetch(`${API_URL}${path}`);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.message || `Request failed with status ${res.status}`);
  }
  return data;
}

export function getHealth() {
  return request('/api/health');
}
