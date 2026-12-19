import { TASK_PRIORITIES, TASK_STATUSES } from '../utils/tasks';

const selectClass = 'rounded-md border border-slate-300 bg-white px-2 py-2 text-sm';

function TaskFilters({ filters, onChange, statuses = TASK_STATUSES }) {
  const update = (event) => onChange({ ...filters, [event.target.name]: event.target.value });

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <input
        type="search"
        name="search"
        aria-label="Search tasks"
        placeholder="Search title or description"
        value={filters.search}
        onChange={update}
        className="min-w-48 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
      />
      <select name="status" aria-label="Filter by status" value={filters.status} onChange={update} className={selectClass}>
        <option value="">All statuses</option>
        {statuses.map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
      <select name="priority" aria-label="Filter by priority" value={filters.priority} onChange={update} className={selectClass}>
        <option value="">All priorities</option>
        {TASK_PRIORITIES.map((priority) => (
          <option key={priority}>{priority}</option>
        ))}
      </select>
    </div>
  );
}

export default TaskFilters;
