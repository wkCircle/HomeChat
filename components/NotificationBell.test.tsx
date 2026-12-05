import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { NotificationBell } from './NotificationBell';
import { addNotification } from '@/lib/notifications';

beforeEach(() => {
  localStorage.clear();
});

it('shows and dismisses persisted notifications', async () => {
  render(<NotificationBell />);
  addNotification('Check your inbox to verify the login email.');

  await waitFor(() => expect(
    screen.getByRole('button', { name: /Notifications, 1 unread/ }),
  ).toBeInTheDocument());
  await userEvent.click(screen.getByRole('button', { name: /Notifications, 1 unread/ }));
  expect(screen.getByText('Check your inbox to verify the login email.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Notifications, 1 unread/ }));
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Notifications' }));
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

  expect(screen.queryByText('Check your inbox to verify the login email.')).not.toBeInTheDocument();
});
