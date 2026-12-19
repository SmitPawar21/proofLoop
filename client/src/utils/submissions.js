const MB = 1024 * 1024;

// Mirrors the server's limits for instant feedback. The server also checks the
// file's actual contents, which the browser can't do reliably.
export const EVIDENCE_TYPES = {
  image: { label: 'Image', accept: 'image/jpeg,image/png,image/webp', mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * MB, hint: 'JPEG, PNG or WebP, up to 5 MB' },
  pdf: { label: 'PDF', accept: 'application/pdf', mimeTypes: ['application/pdf'], maxBytes: 10 * MB, hint: 'PDF, up to 10 MB' },
  url: { label: 'Link', hint: 'A public http(s) link, e.g. a deployed page or pull request' },
};

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

function isValidUrl(text) {
  try {
    const url = new URL(text);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.');
  } catch {
    return false;
  }
}

export function validateEvidenceForm({ type, file, url, description }) {
  const errors = {};

  if (type === 'url') {
    if (!url.trim()) errors.url = 'Enter a link to your evidence';
    else if (url.trim().length > 2048) errors.url = 'Link must be at most 2048 characters';
    else if (!isValidUrl(url.trim())) errors.url = 'Enter a valid URL starting with http:// or https://';
  } else {
    const rule = EVIDENCE_TYPES[type];
    if (!file) errors.file = `Choose a file (${rule.hint})`;
    else if (!rule.mimeTypes.includes(file.type)) errors.file = `The file must be ${rule.hint.split(',')[0]}`;
    else if (file.size > rule.maxBytes) errors.file = `The file is too large (${formatBytes(file.size)}). Maximum is ${formatBytes(rule.maxBytes)}`;
  }

  if (description.trim().length > 1000) errors.description = 'Description must be at most 1000 characters';
  return errors;
}

// Same rules the server applies. Returns why the contributor can't submit, or null.
// `submissions` is newest first.
export function getSubmitBlocker(task, submissions) {
  const latest = submissions[0];
  if (task.status === 'Completed') return 'This task is already completed.';
  if (latest?.status === 'Approved') return 'Your evidence has been approved. It can no longer be changed.';
  if (latest?.status === 'Pending Review') return 'Your latest submission is awaiting review.';
  return null;
}
