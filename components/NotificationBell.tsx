'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AppNotification,
  dismissNotification,
  getNotifications,
  HOMEAI_NOTIFICATION_EVENT,
  markNotificationsRead,
} from '@/lib/notifications';

export function NotificationBell() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  const close = () => {
    setOpen(false);
    void markNotificationsRead().catch((caught) => {
      setError(caught instanceof Error ? caught.message : 'Notifications could not be marked read');
    });
  };

  useEffect(() => {
    const update = () => {
      void getNotifications()
        .then(setNotifications)
        .catch((caught) => {
          setError(caught instanceof Error ? caught.message : 'Notifications unavailable');
        });
    };
    update();
    window.addEventListener(HOMEAI_NOTIFICATION_EVENT, update);
    return () => window.removeEventListener(HOMEAI_NOTIFICATION_EVENT, update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) close();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('mousedown', dismiss);
      document.removeEventListener('keydown', keyboard);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
        className="relative rounded p-1.5 text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:text-gray-400 dark:hover:bg-gray-700"
      >
        <BellIcon />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] text-white">
            {unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-10 z-40 w-80 rounded-lg border border-gray-200 bg-white p-3 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
            Notifications
          </h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-gray-500">No new notifications.</p>
          ) : (
            <ul className="space-y-2">
              {notifications.map((notification) => (
                <li key={notification.id} className={`flex items-start gap-2 rounded-md p-2 ${
                  notification.read_at
                    ? 'bg-gray-50 dark:bg-gray-700'
                    : 'bg-indigo-50 ring-1 ring-indigo-100 dark:bg-indigo-950 dark:ring-indigo-900'
                }`}>
                  <p className="flex-1 text-sm text-gray-700 dark:text-gray-200">
                    {notification.message}
                  </p>
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => void dismissNotification(notification.id)}
                    className="rounded px-1 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}

function BellIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  );
}
