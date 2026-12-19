// Status and priority badges. The text always says what the colour means.

const base = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

const STATUS_STYLES = {
  Assigned: ['bg-slate-50 text-slate-700 ring-slate-200', 'bg-slate-400'],
  'In Progress': ['bg-blue-50 text-blue-800 ring-blue-200', 'bg-blue-500'],
  Completed: ['bg-green-50 text-green-800 ring-green-200', 'bg-green-600'],
};

const SUBMISSION_STYLES = {
  'Pending Review': ['bg-amber-50 text-amber-800 ring-amber-200', 'bg-amber-500'],
  Approved: ['bg-green-50 text-green-800 ring-green-200', 'bg-green-600'],
  Rejected: ['bg-red-50 text-red-800 ring-red-200', 'bg-red-500'],
};

const PRIORITY_STYLES = {
  Low: 'bg-white text-slate-600 ring-slate-200',
  Medium: 'bg-amber-50 text-amber-800 ring-amber-200',
  High: 'bg-red-50 text-red-700 ring-red-200',
};

function DotBadge({ styles, children }) {
  const [badge, dot] = styles;
  return (
    <span className={`${base} ${badge}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <DotBadge styles={STATUS_STYLES[status] || STATUS_STYLES.Assigned}>{status}</DotBadge>;
}

export function SubmissionStatusBadge({ status }) {
  return <DotBadge styles={SUBMISSION_STYLES[status] || SUBMISSION_STYLES['Pending Review']}>{status}</DotBadge>;
}

export function PriorityBadge({ priority }) {
  return <span className={`${base} ${PRIORITY_STYLES[priority] || PRIORITY_STYLES.Low}`}>{priority}</span>;
}

export function OverdueBadge() {
  return <span className={`${base} bg-red-600 text-white ring-red-600`}>Overdue</span>;
}
