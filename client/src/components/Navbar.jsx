import { Link, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { getHomePath } from '../utils/auth';
import NotificationBell from './NotificationBell';

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3 text-sm">
        <Link to="/" className="text-lg font-semibold text-slate-900">
          ProofLoop
        </Link>

        {user ? (
          <div className="flex items-center gap-4">
            {user.role === 'admin' ? (
              <>
                <Link to="/admin" className="text-slate-700 hover:text-slate-900">Tasks</Link>
                <Link to="/admin/users" className="text-slate-700 hover:text-slate-900">Users</Link>
              </>
            ) : user.role === 'reviewer' ? (
              <>
                <Link to="/reviewer" className="text-slate-700 hover:text-slate-900">Reviews</Link>
                <Link to="/reviewer/tasks" className="text-slate-700 hover:text-slate-900">Tasks</Link>
              </>
            ) : (
              <Link to={getHomePath(user.role)} className="text-slate-700 hover:text-slate-900">
                Dashboard
              </Link>
            )}
            <NotificationBell />
            <span className="text-slate-600">
              {user.name}{' '}
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs capitalize">{user.role}</span>
            </span>
            <button type="button" onClick={handleLogout}
              className="rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100">
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <Link to="/login" className="text-slate-700 hover:text-slate-900">Log in</Link>
            <Link to="/register" className="rounded-md bg-slate-900 px-3 py-1 text-white hover:bg-slate-700">
              Register
            </Link>
          </div>
        )}
      </nav>
    </header>
  );
}

export default Navbar;
