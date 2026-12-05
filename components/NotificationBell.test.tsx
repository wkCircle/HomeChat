import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { NotificationBell } from './NotificationBell';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{
        id: 'notification-id',
        kind: 'email_verification_required',
        message: 'Check your inbox to verify the login email.',
        read_at: null,
        created_at: '2026-01-01T00:00:00Z',
      }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{
        id: 'notification-id',
        kind: 'email_verification_required',
        message: 'Check your inbox to verify the login email.',
        read_at: '2026-01-02T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z',
      }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 })),
  );
});

it('shows and dismisses persisted notifications', async () => {
  render(<NotificationBell />);

  await waitFor(() => expect(
    screen.getByRole('button', { name: /Notifications, 1 unread/ }),
  ).toBeInTheDocument());
  await userEvent.click(screen.getByRole('button', { name: /Notifications, 1 unread/ }));
  expect(screen.getByText('Check your inbox to verify the login email.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Notifications, 1 unread/ }));
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Notifications' }));
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

  await waitFor(() => expect(
    screen.queryByText('Check your inbox to verify the login email.'),
  ).not.toBeInTheDocument());
});
