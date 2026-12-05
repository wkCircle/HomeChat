import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ClientAuthGuard, { invalidateCachedSessionCheck } from './ClientAuthGuard';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}));

it('validates a current access session without rotating refresh credentials', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  render(<ClientAuthGuard><span>chat</span></ClientAuthGuard>);

  expect(await screen.findByText('chat')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', {
    credentials: 'include',
  });
  vi.unstubAllGlobals();
});

it('refreshes only when the access session expired', async () => {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}', { status: 401 }))
    .mockResolvedValueOnce(new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);

  render(<ClientAuthGuard><span>chat</span></ClientAuthGuard>);

  expect(await screen.findByText('chat')).toBeInTheDocument();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/auth/refresh', {
    method: 'POST',
    credentials: 'include',
  });
  vi.unstubAllGlobals();
});

it('does not reuse a successful result after logout invalidation', async () => {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('{}', { status: 200 }))
    .mockResolvedValueOnce(new Response('{}', { status: 401 }))
    .mockResolvedValueOnce(new Response('{}', { status: 401 }));
  vi.stubGlobal('fetch', fetchMock);
  const first = render(<ClientAuthGuard><span>first</span></ClientAuthGuard>);
  expect(await screen.findByText('first')).toBeInTheDocument();
  first.unmount();

  invalidateCachedSessionCheck();
  render(<ClientAuthGuard><span>second</span></ClientAuthGuard>);

  await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?expired=1'));
  expect(fetchMock).toHaveBeenCalledTimes(3);
  vi.unstubAllGlobals();
});
