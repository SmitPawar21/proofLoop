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

// A row of counts at the top of each role's dashboard. Change `refreshKey`
// to reload them after an action on the same page (e.g. deleting a task).
function DashboardStats({ refreshKey }) {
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
  }, [refreshKey]);

  const tiles = TILES[user.role] || [];

  if (error) return <p className="mb-6 text-sm text-red-700">Couldn't load statistics: {error}</p>;

  return (
    <dl aria-label="Statistics" aria-busy={!stats}
      className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map(([key, label]) => (
        <div key={key} className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <dt className="text-sm text-slate-600">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{stats ? (stats[key] ?? 0) : '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default DashboardStats;
