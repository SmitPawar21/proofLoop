import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import { buttonClass } from './ui';

// Each role's main sections. `end` keeps "Overview" from staying active on /admin/tasks.
export const NAV_ITEMS = {
  admin: [
    { to: '/admin', label: 'Overview', end: true },
    { to: '/admin/tasks', label: 'Tasks' },
    { to: '/admin/users', label: 'Users' },
  ],
  contributor: [{ to: '/contributor', label: 'My tasks' }],
  reviewer: [
    { to: '/reviewer', label: 'Review queue', end: true },
    { to: '/reviewer/tasks', label: 'Tasks' },
  ],
};

const desktopLink = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
  }`;

const mobileLink = ({ isActive }) =>
  `block rounded-md px-3 py-2 text-base font-medium ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50'
  }`;

function Initials({ name }) {
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
      {initials}
    </span>
  );
}

function UserSummary({ user }) {
  return (
    <div className="flex items-center gap-3">
      <Initials name={user.name} />
      <div className="text-sm leading-tight">
        <p className="font-medium text-slate-900">{user.name}</p>
        <p className="text-xs text-slate-500 capitalize">{user.role}</p>
      </div>
    </div>
  );
}

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu after navigating.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  const items = user ? NAV_ITEMS[user.role] || [] : [];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <a href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-base font-semibold tracking-tight text-slate-900">
            <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-sm font-bold text-white">
              P
            </span>
            ProofLoop
          </Link>
          {user && (
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={desktopLink}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-2">
            <NotificationBell />
            <div className="hidden items-center gap-3 border-l border-slate-200 pl-3 md:flex">
              <UserSummary user={user} />
              <button type="button" onClick={handleLogout} className={buttonClass('ghost', 'sm')}>
                Log out
              </button>
            </div>
            <button type="button" onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen} aria-controls="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-5 w-5">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link to="/login" className={buttonClass('ghost', 'sm')}>Log in</Link>
            <Link to="/register" className={buttonClass('primary', 'sm')}>Register</Link>
          </div>
        )}
      </div>

      {/* Rendered only while open, so each link exists once in the page. */}
      {user && menuOpen && (
        <div id="mobile-menu" className="border-t border-slate-200 px-4 pt-2 pb-4 md:hidden">
          <nav aria-label="Main" className="space-y-1">
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={mobileLink}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
            <UserSummary user={user} />
            <button type="button" onClick={handleLogout} className={buttonClass('secondary', 'sm')}>
              Log out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
