import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import DashboardStats from '../components/DashboardStats';
import DeleteTaskDialog from '../components/DeleteTaskDialog';
import { OverdueBadge, PriorityBadge, StatusBadge } from '../components/TaskBadges';
import TaskFilters, { EMPTY_FILTERS } from '../components/TaskFilters';
import { Alert, Button, ButtonLink, Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getMyTasks, getTasks } from '../services/api';
import { formatDate, isOverdue } from '../utils/tasks';

// Shown before a value when a row is displayed as a card on small screens.
function CellLabel({ children }) {
  return <span className="mr-1 text-xs text-slate-500 md:hidden">{children}</span>;
}

// One page for every role. The server decides which tasks come back;
// `mine` uses /api/tasks/my, and admins also get create, edit and delete.
// `showStats` adds the role's statistics row above the list.
function TaskDashboardPage({ title, description, mine = false, statuses, showStats = false }) {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [deleting, setDeleting] = useState(null); // the task waiting for confirmation
  const [notice, setNotice] = useState('');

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
  }, [filters, mine, reloadKey]);

  const retry = useCallback(() => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  }, []);

  function handleDeleted(task) {
    setDeleting(null);
    setTasks((list) => list.filter((item) => item.id !== task.id));
    setNotice(`Deleted "${task.title}".`);
  }

  const filtered = Boolean(filters.search || filters.status || filters.priority);

  let content;
  if (loading) {
    content = <LoadingState label="Loading tasks…" />;
  } else if (error && tasks.length === 0) {
    content = <ErrorState message={error} onRetry={retry} />;
  } else if (tasks.length === 0) {
    content = filtered ? (
      <EmptyState title="No tasks match these filters." description="Try a different search, or clear the filters to see everything."
        action={<Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</Button>} />
    ) : (
      <EmptyState
        title="No tasks yet."
        description={
          isAdmin ? 'Create the first task and assign it to a contributor.'
            : mine ? 'When an admin assigns you a task, it will appear here.'
              : 'Tasks appear here once a contributor starts work on them.'
        }
        action={isAdmin && <ButtonLink to="/admin/tasks/new" size="sm">Create a task</ButtonLink>}
      />
    );
  } else {
    content = (
      <Card as="div" className="overflow-hidden">
        <table className="block w-full text-left text-sm md:table">
          <thead className="hidden border-b border-slate-200 bg-slate-50 text-xs font-medium tracking-wide text-slate-500 uppercase md:table-header-group">
            <tr>
              <th scope="col" className="px-4 py-3">Task</th>
              {!mine && <th scope="col" className="px-4 py-3">Assigned to</th>}
              <th scope="col" className="px-4 py-3">Priority</th>
              <th scope="col" className="px-4 py-3">Deadline</th>
              <th scope="col" className="px-4 py-3">Status</th>
              {isAdmin && <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody className="block divide-y divide-slate-200 md:table-row-group">
            {tasks.map((task) => (
              <tr key={task.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 hover:bg-slate-50 md:table-row md:px-0 md:py-0">
                <td className="w-full md:w-auto md:px-4 md:py-3">
                  <Link to={`/tasks/${task.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
                    {task.title}
                  </Link>
                </td>
                {!mine && (
                  <td className="text-slate-700 md:px-4 md:py-3">
                    <CellLabel>Assigned to</CellLabel>
                    {task.assignedTo?.name}
                  </td>
                )}
                <td className="md:px-4 md:py-3"><PriorityBadge priority={task.priority} /></td>
                <td className="whitespace-nowrap text-slate-700 md:px-4 md:py-3">
                  <CellLabel>Due</CellLabel>
                  {formatDate(task.deadline)} {isOverdue(task) && <OverdueBadge />}
                </td>
                <td className="md:px-4 md:py-3"><StatusBadge status={task.status} /></td>
                {isAdmin && (
                  <td className="flex w-full gap-4 md:table-cell md:w-auto md:px-4 md:py-3 md:text-right md:whitespace-nowrap">
                    {task.status !== 'Completed' && (
                      <Link to={`/admin/tasks/${task.id}/edit`} aria-label={`Edit ${task.title}`}
                        className="font-medium text-slate-700 hover:text-brand-700 hover:underline md:mr-4">
                        Edit
                      </Link>
                    )}
                    <button type="button" onClick={() => setDeleting(task)} aria-label={`Delete ${task.title}`}
                      className="font-medium text-red-600 hover:underline">
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={title} description={description}
        actions={isAdmin && <ButtonLink to="/admin/tasks/new">New task</ButtonLink>} />

      {showStats && <DashboardStats />}

      {notice && <Alert tone="success" className="mb-4" onDismiss={() => setNotice('')}>{notice}</Alert>}
      {/* A refresh that fails while results are showing keeps them, with a message. */}
      {error && tasks.length > 0 && <Alert className="mb-4">{error}</Alert>}

      <TaskFilters filters={filters} onChange={setFilters} statuses={statuses} />
      {!loading && tasks.length > 0 && (
        <p className="mb-2 text-xs text-slate-500">
          {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
        </p>
      )}
      {content}

      {deleting && <DeleteTaskDialog task={deleting} onCancel={() => setDeleting(null)} onDeleted={handleDeleted} />}
    </PageContainer>
  );
}

export default TaskDashboardPage;
