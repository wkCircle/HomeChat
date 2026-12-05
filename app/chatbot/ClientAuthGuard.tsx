"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

let cachedSessionCheck:
  | { fetcher: typeof fetch; startedAt: number; promise: Promise<boolean> }
  | undefined;

export function invalidateCachedSessionCheck() {
  cachedSessionCheck = undefined;
}

async function validateSession(): Promise<boolean> {
  const now = Date.now();
  if (
    cachedSessionCheck
    && cachedSessionCheck.fetcher === fetch
    && now - cachedSessionCheck.startedAt < 5000
  ) {
    return cachedSessionCheck.promise;
  }

  const promise = (async () => {
    let response = await fetch('/api/auth/session', { credentials: 'include' });
    if (response.status === 401) {
      response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
    }
    return response.ok;
  })();
  cachedSessionCheck = { fetcher: fetch, startedAt: now, promise };
  return promise;
}

export default function ClientAuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!await validateSession()) {
          router.replace('/login?expired=1');
          return;
        }
        if (mounted) setChecked(true);
      } catch {
        router.replace('/login?expired=1');
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  if (!checked) return null;
  return <>{children}</>;
}
