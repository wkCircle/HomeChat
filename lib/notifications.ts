export type AppNotification = {
  id: string;
  kind: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

export const HOMEAI_NOTIFICATION_EVENT = 'homeai:notification';

async function responseError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => ({}));
  return new Error(body.detail || fallback);
}

export async function getNotifications(): Promise<AppNotification[]> {
  const response = await fetch('/api/auth/notifications', { credentials: 'include' });
  if (!response.ok) {
    throw await responseError(response, 'Notifications could not be loaded');
  }
  return response.json();
}

export async function addEmailVerificationNotification(): Promise<void> {
  const response = await fetch('/api/auth/notifications/email-verification-required', {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) {
    throw await responseError(response, 'Verification notification could not be created');
  }
  window.dispatchEvent(new Event(HOMEAI_NOTIFICATION_EVENT));
}

export async function dismissNotification(id: string): Promise<void> {
  const response = await fetch(`/api/auth/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await responseError(response, 'Notification could not be dismissed');
  window.dispatchEvent(new Event(HOMEAI_NOTIFICATION_EVENT));
}

export async function markNotificationsRead(): Promise<void> {
  const response = await fetch('/api/auth/notifications/read', {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok) throw await responseError(response, 'Notifications could not be marked read');
  window.dispatchEvent(new Event(HOMEAI_NOTIFICATION_EVENT));
}
