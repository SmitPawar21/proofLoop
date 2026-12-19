import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ActivityList } from '../components/ActivityLog';
import DashboardStats from '../components/DashboardStats';
import { OverdueBadge, StatusBadge } from '../components/TaskBadges';
import { ButtonLink, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader, Section } from '../components/ui';
import { getRecentActivity, getTasks } from '../services/api';
import { formatDate, isOverdue } from '../utils/tasks';

const DAY = 24 * 60 * 60 * 1000;
const ATTENTION_LIMIT = 6;

// Open tasks that are overdue or due within a week, most urgent first.
export function tasksNeedingAttention(tasks, now = Date.now()) {
  return tasks
    .filter((task) => task.status !== 'Completed' && new Date(task.deadline).getTime() < now + 7 * DAY)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
}

// Open and overdue task counts per contributor, busiest first.
export function workloadByContributor(tasks) {
  const rows = new Map();
  for (const task of tasks) {
    if (!task.assignedTo || task.status === 'Completed') continue;
    const row = rows.get(task.assignedTo.id) || { ...task.assignedTo, open: 0, overdue: 0 };
    row.open += 1;
    if (isOverdue(task)) row.overdue += 1;
    rows.set(task.assignedTo.id, row);
  }
  return [...rows.values()].sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
}

// Loads one thing for a section, with its own loading and error state, so a
// slow or failing request doesn't blank the whole page.
function useSection(load) {
  const [state, setState] = useState({ data: null, error: '' });
  const run = useCallback(() => {
    let active = true;
    setState({ data: null, error: '' });
    load()
      .then((data) => active && setState({ data, error: '' }))
      .catch((err) => active && setState({ data: null, error: err.message }));
    return () => {
      active = false;
    };
  }, [load]);
  useEffect(run, [run]);
  return { ...state, retry: run };
}

const loadTasks = () => getTasks().then((data) => data.tasks);
const loadActivity = () => getRecentActivity(12).then((data) => data.activity);

function SectionBody({ section, loadingLabel, children }) {
  if (section.error) return <ErrorState message={section.error} onRetry={section.retry} />;
  if (!section.data) return <LoadingState className="py-8" label={loadingLabel} />;
  return children(section.data);
}

function AdminOverviewPage() {
  const tasks = useSection(loadTasks);
  const activity = useSection(loadActivity);

  return (
    <PageContainer>
      <PageHeader title="Overview" description="Where every task stands, and what's happened recently."
        actions={
          <>
            <ButtonLink to="/admin/tasks" variant="secondary">All tasks</ButtonLink>
            <ButtonLink to="/admin/tasks/new">New task</ButtonLink>
          </>
        } />

      <DashboardStats />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Section id="attention-heading" title="Needs attention"
            actions={<Link to="/admin/tasks" className="text-sm font-medium text-brand-700 hover:underline">View all tasks</Link>}>
            <SectionBody section={tasks} loadingLabel="Loading tasks…">
              {(list) => {
                const urgent = tasksNeedingAttention(list);
                if (urgent.length === 0) {
                  return <EmptyState title="Nothing urgent." description="No open task is overdue or due in the next 7 days." />;
                }
                return (
                  <>
                    <ul aria-label="Tasks needing attention" className="-mx-2 divide-y divide-slate-100">
                      {urgent.slice(0, ATTENTION_LIMIT).map((task) => (
                        <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-3">
                          <div className="min-w-0">
                            <Link to={`/tasks/${task.id}`} className="text-sm font-medium text-slate-900 hover:text-brand-700 hover:underline">
                              {task.title}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {task.assignedTo?.name} · due {formatDate(task.deadline)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {isOverdue(task) && <OverdueBadge />}
                            <StatusBadge status={task.status} />
                          </div>
                        </li>
                      ))}
                    </ul>
                    {urgent.length > ATTENTION_LIMIT && (
                      <p className="mt-2 text-xs text-slate-500">And {urgent.length - ATTENTION_LIMIT} more.</p>
                    )}
                  </>
                );
              }}
            </SectionBody>
          </Section>

          <Section id="workload-heading" title="Team workload">
            <SectionBody section={tasks} loadingLabel="Loading workload…">
              {(list) => {
                const rows = workloadByContributor(list);
                if (rows.length === 0) {
                  return <EmptyState title="No open tasks." description="Contributors' open tasks will be counted here." />;
                }
                return (
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Open tasks per contributor</caption>
                    <thead className="text-xs text-slate-500">
                      <tr>
                        <th scope="col" className="pb-2 font-medium">Contributor</th>
                        <th scope="col" className="pb-2 text-right font-medium">Open</th>
                        <th scope="col" className="pb-2 text-right font-medium">Overdue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2 text-slate-900">{row.name}</td>
                          <td className="py-2 text-right text-slate-900 tabular-nums">{row.open}</td>
                          <td className={`py-2 text-right tabular-nums ${row.overdue ? 'font-medium text-red-700' : 'text-slate-500'}`}>
                            {row.overdue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              }}
            </SectionBody>
          </Section>
        </div>

        <Section id="recent-heading" title="Recent activity" className="lg:col-span-2">
          <SectionBody section={activity} loadingLabel="Loading activity…">
            {(list) =>
              list.length === 0 ? (
                <EmptyState title="No activity yet." description="Task changes, submissions and review decisions will appear here." />
              ) : (
                <ActivityList activity={list} showTask label="Recent activity" />
              )
            }
          </SectionBody>
        </Section>
      </div>
    </PageContainer>
  );
}

export default AdminOverviewPage;
