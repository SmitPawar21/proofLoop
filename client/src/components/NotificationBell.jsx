import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getNotifications, getUnreadCount, markAllNotificationsRead, markNotificationRead } from '../services/api';
import { formatDate } from '../utils/tasks';

// How often the unread count is refreshed. It's also refreshed when the
// window regains focus, so this only matters for a tab left open.
export const POLL_INTERVAL_MS = 30_000;

function linkFor(notification) {
  if (notification.submission) return `/submissions/${notification.submission}`;
  if (notification.task) return `/tasks/${notification.task}`;
  return null;
}

function NotificationBell() {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState(null);
  const [error, setError] = useState('');
  const panelRef = useRef(null);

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

  // Close on a click outside the panel or on Escape.
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => panelRef.current && !panelRef.current.contains(event.target) && setOpen(false);
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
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
      <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="true"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative rounded-md border border-slate-300 px-3 py-1 hover:bg-slate-100">
        Notifications
        {unread > 0 && (
          <span aria-hidden="true"
            className="ml-2 inline-block min-w-5 rounded-full bg-slate-900 px-1.5 text-center text-xs font-medium text-white tabular-nums">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Notifications"
          className="absolute right-0 z-10 mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
            <span className="font-medium text-slate-900">Notifications</span>
            {unread > 0 && (
              <button type="button" onClick={handleMarkAll} className="text-xs text-slate-600 hover:underline">
                Mark all as read
              </button>
            )}
          </div>

          {error && <p role="alert" className="px-4 py-3 text-sm text-red-700">{error}</p>}
          {!error && !notifications && <p className="px-4 py-3 text-sm text-slate-500">Loading…</p>}
          {notifications?.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No notifications yet.</p>}
          {notifications?.length > 0 && (
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <button type="button" onClick={() => handleSelect(notification)}
                    className={`block w-full px-4 py-3 text-left text-sm hover:bg-slate-50 ${notification.readAt ? 'text-slate-600' : 'bg-slate-50 text-slate-900'}`}>
                    <span className="flex items-start gap-2">
                      {!notification.readAt && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-900">
                          <span className="sr-only">Unread: </span>
                        </span>
                      )}
                      <span className={notification.readAt ? '' : 'font-medium'}>{notification.message}</span>
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">{formatDate(notification.createdAt)}</span>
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
