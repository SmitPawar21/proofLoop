import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getUsers, updateUserRole } from '../services/api';

const ROLES = ['admin', 'contributor', 'reviewer'];

function AdminPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getUsers()
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleRoleChange(id, role) {
    setError('');
    try {
      const { user } = await updateUserRole(id, role);
      setUsers((list) => list.map((item) => (item.id === id ? user : item)));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold text-slate-900">Admin</h1>
      <p className="mt-1 mb-4 text-slate-600">Manage user roles.</p>

      {error && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading users…</p>
      ) : (
        <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-left text-sm">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-slate-200">
                <td className="px-3 py-2">{user.name}</td>
                <td className="px-3 py-2">{user.email}</td>
                <td className="px-3 py-2">
                  <select
                    aria-label={`Role for ${user.email}`}
                    value={user.role}
                    disabled={user.id === currentUser.id}
                    onChange={(event) => handleRoleChange(user.id, event.target.value)}
                    className="rounded-md border border-slate-300 px-2 py-1 disabled:bg-slate-100"
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

export default AdminPage;
