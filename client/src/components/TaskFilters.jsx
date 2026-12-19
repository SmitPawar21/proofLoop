import { TASK_PRIORITIES, TASK_STATUSES } from '../utils/tasks';

export const EMPTY_FILTERS = { search: '', status: '', priority: '' };

const controlClass =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none';

function TaskFilters({ filters, onChange, statuses = TASK_STATUSES }) {
  const update = (event) => onChange({ ...filters, [event.target.name]: event.target.value });

  return (
    <div role="search" className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <input
        type="search"
        name="search"
        aria-label="Search tasks"
        placeholder="Search title or description"
        value={filters.search}
        onChange={update}
        className={`${controlClass} col-span-2 min-w-48 sm:flex-1`}
      />
      <select name="status" aria-label="Filter by status" value={filters.status} onChange={update} className={controlClass}>
        <option value="">All statuses</option>
        {statuses.map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
      <select name="priority" aria-label="Filter by priority" value={filters.priority} onChange={update} className={controlClass}>
        <option value="">All priorities</option>
        {TASK_PRIORITIES.map((priority) => (
          <option key={priority}>{priority}</option>
        ))}
      </select>
    </div>
  );
}

export default TaskFilters;
