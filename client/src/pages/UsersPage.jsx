import { useEffect, useState } from 'react';
import { Alert, Card, EmptyState, ErrorState, LoadingState, PageContainer, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getUsers, updateUserRole } from '../services/api';

const ROLES = ['admin', 'contributor', 'reviewer'];
const ROLE_HELP = {
  admin: 'Admins create and assign tasks and manage users.',
  contributor: 'Contributors work on assigned tasks and submit evidence.',
  reviewer: 'Reviewers approve or reject submitted evidence.',
};

function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(null); // id of the user being updated
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    getUsers()
      .then((data) => setUsers(data.users))
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, [reloadKey]);

  async function handleRoleChange(id, role) {
    setError('');
    setNotice('');
    setSaving(id);
    try {
      const { user } = await updateUserRole(id, role);
      setUsers((list) => list.map((item) => (item.id === id ? user : item)));
      setNotice(`${user.name} is now ${user.role === 'admin' ? 'an' : 'a'} ${user.role}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  }

  const counts = Object.fromEntries(ROLES.map((role) => [role, users.filter((user) => user.role === role).length]));

  return (
    <PageContainer size="md">
      <PageHeader title="Users" description="Manage who can create tasks, submit evidence and review it." />

      <ul className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="Roles">
        {ROLES.map((role) => (
          <li key={role} className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
            <p className="font-medium text-slate-900 capitalize">
              {role}s{!loading && !loadError && <span className="ml-1 font-normal text-slate-500">· {counts[role]}</span>}
            </p>
            <p className="mt-1 text-xs text-slate-500">{ROLE_HELP[role]}</p>
          </li>
        ))}
      </ul>

      {notice && <Alert tone="success" className="mb-4" onDismiss={() => setNotice('')}>{notice}</Alert>}
      {error && <Alert className="mb-4" onDismiss={() => setError('')}>{error}</Alert>}

      {loading ? (
        <LoadingState label="Loading users…" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
      ) : users.length === 0 ? (
        <EmptyState title="No users yet." />
      ) : (
        <Card as="div" className="overflow-hidden">
          <table className="block w-full text-left text-sm md:table">
            <thead className="hidden border-b border-slate-200 bg-slate-50 text-xs font-medium tracking-wide text-slate-500 uppercase md:table-header-group">
              <tr>
                <th scope="col" className="px-4 py-3">Name</th>
                <th scope="col" className="px-4 py-3">Email</th>
                <th scope="col" className="px-4 py-3">Role</th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-slate-200 md:table-row-group">
              {users.map((user) => {
                const isSelf = user.id === currentUser.id;
                return (
                  <tr key={user.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 md:table-row md:px-0 md:py-0">
                    <td className="font-medium text-slate-900 md:px-4 md:py-3">
                      {user.name}
                      {isSelf && <span className="ml-2 text-xs font-normal text-slate-500">(you)</span>}
                    </td>
                    <td className="order-last w-full text-slate-600 md:order-none md:w-auto md:px-4 md:py-3">{user.email}</td>
                    <td className="md:px-4 md:py-3">
                      <select
                        aria-label={`Role for ${user.email}`}
                        value={user.role}
                        disabled={isSelf || saving === user.id}
                        title={isSelf ? "You can't change your own role" : undefined}
                        onChange={(event) => handleRoleChange(user.id, event.target.value)}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm capitalize shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </PageContainer>
  );
}

export default UsersPage;
