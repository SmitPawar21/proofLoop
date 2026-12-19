const STATUS_STYLES = {
  Assigned: 'bg-slate-100 text-slate-700',
  'In Progress': 'bg-blue-100 text-blue-800',
  Completed: 'bg-green-100 text-green-800',
};

const PRIORITY_STYLES = {
  Low: 'bg-slate-100 text-slate-600',
  Medium: 'bg-amber-100 text-amber-800',
  High: 'bg-red-100 text-red-800',
};

const base = 'inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium';

export function StatusBadge({ status }) {
  return <span className={`${base} ${STATUS_STYLES[status] || STATUS_STYLES.Assigned}`}>{status}</span>;
}

export function PriorityBadge({ priority }) {
  return <span className={`${base} ${PRIORITY_STYLES[priority] || PRIORITY_STYLES.Low}`}>{priority}</span>;
}

const SUBMISSION_STYLES = {
  'Pending Review': 'bg-amber-100 text-amber-800',
  Approved: 'bg-green-100 text-green-800',
  Rejected: 'bg-red-100 text-red-800',
};

export function SubmissionStatusBadge({ status }) {
  return <span className={`${base} ${SUBMISSION_STYLES[status] || SUBMISSION_STYLES['Pending Review']}`}>{status}</span>;
}

export function OverdueBadge() {
  return <span className={`${base} bg-red-600 text-white`}>Overdue</span>;
}
