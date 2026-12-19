import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { getHomePath } from '../utils/auth';
import { LoadingState } from './ui';

const Loading = () => <LoadingState className="py-24" />;

// Only for signed-in users, optionally limited to some roles.
// This only controls what the UI shows; the API enforces access on its own.
export function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={getHomePath(user.role)} replace />;

  return children;
}

// Login and register pages: signed-in users are sent to their dashboard.
export function GuestRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <Loading />;
  if (user) return <Navigate to={getHomePath(user.role)} replace />;

  return children;
}
