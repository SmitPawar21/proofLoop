import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getStats } from '../services/api';

// The server returns different numbers per role; this sets their order and labels.
const TILES = {
  admin: [
    ['totalTasks', 'Total tasks'],
    ['assignedTasks', 'Assigned tasks'],
    ['pendingReviews', 'Awaiting review'],
    ['approvedSubmissions', 'Approved submissions'],
    ['rejectedSubmissions', 'Rejected submissions'],
    ['overdueTasks', 'Overdue tasks'],
  ],
  contributor: [
    ['assignedTasks', 'Assigned tasks'],
    ['inProgressTasks', 'In progress'],
    ['pendingReviews', 'Awaiting review'],
    ['approvedSubmissions', 'Approved submissions'],
    ['rejectedSubmissions', 'Rejected submissions'],
  ],
  reviewer: [
    ['pendingReviews', 'Awaiting review'],
    ['reviewedSubmissions', 'Reviewed by you'],
    ['approvedSubmissions', 'Approved by you'],
    ['rejectedSubmissions', 'Rejected by you'],
  ],
};

// Full class names, so Tailwind can find them.
const COLUMNS = {
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-5',
  6: 'lg:grid-cols-6',
};

// A row of counts at the top of each role's dashboard, loaded when the page opens.
function DashboardStats() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getStats()
      .then((data) => active && (setStats(data.stats), setError('')))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  const tiles = TILES[user.role] || [];

  if (error) {
    return (
      <p role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        Couldn&apos;t load statistics: {error}
      </p>
    );
  }

  return (
    <dl aria-label="Statistics" aria-busy={!stats}
      className={`mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 ${COLUMNS[tiles.length] || ''}`}>
      {tiles.map(([key, label]) => (
        <div key={key} className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <dt className="text-sm text-slate-600">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {stats ? (stats[key] ?? 0) : <span className="inline-block h-7 w-10 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" aria-label="Loading" />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default DashboardStats;
