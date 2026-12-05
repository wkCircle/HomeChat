export type AppNotification = {
  id: string;
  message: string;
  read: boolean;
};

const STORAGE_KEY = 'homeai:notifications';
export const HOMEAI_NOTIFICATION_EVENT = 'homeai:notification';

function readNotifications(): AppNotification[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Omit<AppNotification, 'read'> & { read?: boolean } =>
          typeof item === 'object'
          && item !== null
          && 'id' in item
          && typeof item.id === 'string'
          && 'message' in item
          && typeof item.message === 'string',
      )
      .map((item) => ({ ...item, read: item.read === true }));
  } catch {
    return [];
  }
}

export function getNotifications(): AppNotification[] {
  if (typeof window === 'undefined') return [];
  return readNotifications();
}

export function addNotification(message: string): void {
  if (typeof window === 'undefined') return;
  const notification = { id: crypto.randomUUID(), message, read: false };
  const notifications = [...readNotifications(), notification];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  window.dispatchEvent(new CustomEvent(HOMEAI_NOTIFICATION_EVENT, { detail: notifications }));
}

export function dismissNotification(id: string): void {
  if (typeof window === 'undefined') return;
  const notifications = readNotifications().filter((notification) => notification.id !== id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  window.dispatchEvent(new CustomEvent(HOMEAI_NOTIFICATION_EVENT, { detail: notifications }));
}

export function markNotificationsRead(): void {
  if (typeof window === 'undefined') return;
  const notifications = readNotifications().map((notification) => ({
    ...notification,
    read: true,
  }));
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  window.dispatchEvent(new CustomEvent(HOMEAI_NOTIFICATION_EVENT, { detail: notifications }));
}
