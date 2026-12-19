import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import DashboardStats from '../components/DashboardStats';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/TaskBadges';
import TaskFilters from '../components/TaskFilters';
import { useAuth } from '../context/AuthContext';
import { deleteTask, getMyTasks, getTasks } from '../services/api';
import { formatDate, isOverdue } from '../utils/tasks';

// One page for every role. The server decides which tasks come back;
// `mine` uses /api/tasks/my, and admins also get create, edit and delete.
// `showStats` adds the role's statistics row above the list.
function TaskDashboardPage({ title, description, mine = false, statuses, showStats = false }) {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [filters, setFilters] = useState({ search: '', status: '', priority: '' });
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statsKey, setStatsKey] = useState(0);

  useEffect(() => {
    let active = true;
    // Wait for a pause in typing before searching; other filters apply at once.
    const timer = setTimeout(
      () => {
        const load = mine ? getMyTasks : getTasks;
        load(filters)
          .then((data) => {
            if (!active) return;
            setTasks(data.tasks);
            setError('');
          })
          .catch((err) => active && setError(err.message))
          .finally(() => active && setLoading(false));
      },
      filters.search ? 300 : 0
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters, mine]);

  async function handleDelete(task) {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    try {
      await deleteTask(task.id);
      setTasks((list) => list.filter((item) => item.id !== task.id));
      setStatsKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  const filtered = filters.search || filters.status || filters.priority;

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-slate-600">{description}</p>
        </div>
        {isAdmin && (
          <Link to="/admin/tasks/new" className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
            New task
          </Link>
        )}
      </div>

      {showStats && <DashboardStats refreshKey={statsKey} />}

      <TaskFilters filters={filters} onChange={setFilters} statuses={statuses} />

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          {filtered ? 'No tasks match these filters.' : 'No tasks yet.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-medium">Task</th>
                {!mine && <th className="px-3 py-2 font-medium">Assigned to</th>}
                <th className="px-3 py-2 font-medium">Priority</th>
                <th className="px-3 py-2 font-medium">Deadline</th>
                <th className="px-3 py-2 font-medium">Status</th>
                {isAdmin && <th className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id} className="border-t border-slate-200 align-top">
                  <td className="px-3 py-2">
                    <Link to={`/tasks/${task.id}`} className="font-medium text-slate-900 hover:underline">
                      {task.title}
                    </Link>
                  </td>
                  {!mine && <td className="px-3 py-2 text-slate-700">{task.assignedTo?.name}</td>}
                  <td className="px-3 py-2"><PriorityBadge priority={task.priority} /></td>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                    {formatDate(task.deadline)} {isOverdue(task) && <OverdueBadge />}
                  </td>
                  <td className="px-3 py-2"><StatusBadge status={task.status} /></td>
                  {isAdmin && (
                    <td className="px-3 py-2 whitespace-nowrap text-right">
                      {task.status !== 'Completed' && (
                        <Link to={`/admin/tasks/${task.id}/edit`} aria-label={`Edit ${task.title}`} className="mr-3 text-slate-700 hover:underline">
                          Edit
                        </Link>
                      )}
                      <button type="button" onClick={() => handleDelete(task)} aria-label={`Delete ${task.title}`} className="text-red-600 hover:underline">
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

export default TaskDashboardPage;
