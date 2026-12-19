import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getNotifications, getUnreadCount, markAllNotificationsRead, markNotificationRead } from '../services/api';
import { formatDate } from '../utils/tasks';
import { LoadingState } from './ui';

// How often the unread count is refreshed. It's also refreshed when the
// window regains focus, so this only matters for a tab left open.
export const POLL_INTERVAL_MS = 30_000;

function linkFor(notification) {
  if (notification.submission) return `/submissions/${notification.submission}`;
  if (notification.task) return `/tasks/${notification.task}`;
  return null;
}

function BellIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function NotificationBell() {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState(null);
  const [error, setError] = useState('');
  const panelRef = useRef(null);
  const buttonRef = useRef(null);

  const refreshCount = useCallback(() => {
    // A failed poll keeps the last known count; the next one will retry.
    getUnreadCount().then((data) => setUnread(data.unreadCount)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, POLL_INTERVAL_MS);
    window.addEventListener('focus', refreshCount);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshCount);
    };
  }, [refreshCount]);

  // Close on a click outside the panel, or on Escape (focus goes back to the button).
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => panelRef.current && !panelRef.current.contains(event.target) && setOpen(false);
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function toggle() {
    if (open) return setOpen(false);
    setOpen(true);
    setError('');
    try {
      const data = await getNotifications();
      setNotifications(data.notifications);
      setUnread(data.unreadCount);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSelect(notification) {
    try {
      if (!notification.readAt) {
        const data = await markNotificationRead(notification.id);
        setUnread(data.unreadCount);
        setNotifications((list) => list.map((item) => (item.id === notification.id ? data.notification : item)));
      }
    } catch (err) {
      return setError(err.message);
    }
    const to = linkFor(notification);
    if (to) {
      setOpen(false);
      navigate(to);
    }
  }

  async function handleMarkAll() {
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setUnread(0);
      setNotifications((list) => list?.map((item) => ({ ...item, readAt: item.readAt || now })));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <button ref={buttonRef} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="true"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        <BellIcon />
        <span className="sr-only">Notifications</span>
        {unread > 0 && (
          <span aria-hidden="true"
            className="absolute top-0.5 right-0.5 min-w-[1.125rem] rounded-full bg-brand-600 px-1 text-center text-[0.6875rem] leading-[1.125rem] font-semibold text-white tabular-nums ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        // Full width under the header on phones; a dropdown from the button on larger screens.
        <div role="dialog" aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-40 rounded-lg border border-slate-200 bg-white shadow-lg sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            {unread > 0 && (
              <button type="button" onClick={handleMarkAll} className="text-xs font-medium text-brand-700 hover:underline">
                Mark all as read
              </button>
            )}
          </div>

          {error && <p role="alert" className="px-4 py-3 text-sm text-red-700">{error}</p>}
          {!error && !notifications && <LoadingState className="py-8" label="Loading notifications…" />}
          {notifications?.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium text-slate-900">No notifications yet.</p>
              <p className="mt-1 text-xs text-slate-500">Assignments and review decisions will appear here.</p>
            </div>
          )}
          {notifications?.length > 0 && (
            <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button type="button" onClick={() => handleSelect(notification)}
                    className={`block w-full px-4 py-3 text-left text-sm hover:bg-slate-50 ${
                      notification.readAt ? 'text-slate-600' : 'bg-brand-50/60 text-slate-900'
                    }`}>
                    <span className="flex items-start gap-2">
                      {!notification.readAt && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600">
                          <span className="sr-only">Unread: </span>
                        </span>
                      )}
                      <span className={notification.readAt ? '' : 'font-medium'}>{notification.message}</span>
                    </span>
                    <span className={`mt-1 block text-xs text-slate-500 ${notification.readAt ? '' : 'pl-4'}`}>
                      {formatDate(notification.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
