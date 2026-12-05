"use client";

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  registerWithEmail,
  completeGoogleSignIn,
  linkEmailIdentity,
  linkGoogleIdentity,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../../lib/firebaseAuth';

type Mode = 'sign-in' | 'register';

function LoginPageInner() {
  const router = useRouter();
  const search = useSearchParams();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [providerPassword, setProviderPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setLoading] = useState(false);
  const redirectChecked = useRef(false);

  useEffect(() => {
    if (redirectChecked.current) return;
    redirectChecked.current = true;
    setLoading(true);
    void completeGoogleSignIn()
      .then((completed) => {
        if (completed) router.replace('/chatbot');
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'Google sign-in failed');
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function exchangeErrorLabel(operation: () => Promise<void>, fallback: string) {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await operation();
      router.push('/chatbot');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : fallback);
    } finally {
      setLoading(false);
    }
  }

  async function handleFirebaseSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (mode === 'register') {
      setError('');
      setNotice('');
      setLoading(true);
      try {
        await registerWithEmail(email, password);
        setNotice('Verification email sent. Verify it, then sign in.');
        setMode('sign-in');
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Registration failed');
      } finally {
        setLoading(false);
      }
      return;
    }
    await exchangeErrorLabel(
      () => signInWithEmail(email, password),
      'Email sign-in failed',
    );
  }

  async function handleGoogle() {
    await exchangeErrorLabel(signInWithGoogle, 'Google sign-in failed');
  }

  async function handleLegacyLogin(event: React.FormEvent) {
    event.preventDefault();
    await exchangeErrorLabel(async () => {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || 'Email or password incorrect');
      }
    }, 'Existing HomeAI sign-in failed');
  }

  async function handleLinkGoogle(event: React.FormEvent) {
    event.preventDefault();
    await exchangeErrorLabel(async () => {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || 'Email or password incorrect');
      }
      await linkGoogleIdentity();
    }, 'Google identity could not be linked');
  }

  async function handleLinkEmail(event: React.FormEvent) {
    event.preventDefault();
    await exchangeErrorLabel(async () => {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || 'Email or password incorrect');
      }
      await linkEmailIdentity(email, providerPassword);
    }, 'Email identity could not be linked');
  }

  async function handlePasswordReset() {
    if (!email) {
      setError('Enter your email first');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await requestPasswordReset(email);
    } catch {
      // Keep the response generic so it cannot reveal account existence.
    } finally {
      setNotice('If an Identity Platform account exists, a reset email has been sent.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4 dark:bg-gray-900">
      <div className="w-full max-w-md space-y-6 rounded-xl bg-white p-8 shadow-md dark:bg-gray-800">
        <div>
          <h1 className="text-center text-2xl font-semibold text-indigo-600">
            Pikachu HomeAI
          </h1>
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-300">
            Sign in securely to your private HomeAI workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={isLoading}
          className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
          or use email
          <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
        </div>

        <div className="flex rounded-lg bg-gray-100 p-1 dark:bg-gray-700">
          <button
            type="button"
            onClick={() => setMode('sign-in')}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm ${
              mode === 'sign-in'
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-gray-800'
                : 'text-gray-500'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm ${
              mode === 'register'
                ? 'bg-white text-indigo-600 shadow-sm dark:bg-gray-800'
                : 'text-gray-500'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleFirebaseSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={6}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
            />
          </label>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-600 disabled:opacity-50"
          >
            {isLoading
              ? 'Working…'
              : mode === 'register'
                ? 'Register and send verification email'
                : 'Sign in with email'}
          </button>
          {mode === 'sign-in' && (
            <button
              type="button"
              onClick={handlePasswordReset}
              disabled={isLoading}
              className="w-full text-center text-sm text-indigo-600 hover:underline"
            >
              Forgot password?
            </button>
          )}
        </form>

        {notice && <p className="text-sm text-green-700 dark:text-green-400">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {search.get('expired') && !error && (
          <p role="alert" className="text-sm text-red-600">
            Session expired — please sign in again.
          </p>
        )}

        <details className="border-t border-gray-200 pt-4 dark:border-gray-700">
          <summary className="cursor-pointer text-sm text-gray-500">
            Existing HomeAI password account
          </summary>
          <p className="mt-3 text-xs text-gray-500">
            Temporary rollback path for accounts not yet linked to Google Identity Platform.
          </p>
          <form onSubmit={handleLegacyLogin} className="mt-3 space-y-3">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
              Identity Platform email password
              <input
                type="password"
                value={providerPassword}
                onChange={(event) => setProviderPassword(event.target.value)}
                autoComplete="current-password"
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
              />
            </label>
            <div className="grid gap-2">
              <button
                type="submit"
                disabled={isLoading || !email || !password}
                className="w-full rounded-xl border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600"
              >
                Sign in with existing HomeAI password
              </button>
              <button
                type="button"
                onClick={handleLinkGoogle}
                disabled={isLoading || !email || !password}
                className="w-full rounded-xl border border-indigo-300 px-4 py-2 text-sm text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-700"
              >
                Sign in and connect Google
              </button>
              <button
                type="button"
                onClick={handleLinkEmail}
                disabled={isLoading || !email || !password || !providerPassword}
                className="w-full rounded-xl border border-indigo-300 px-4 py-2 text-sm text-indigo-600 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-700"
              >
                Sign in and connect email identity
              </button>
            </div>
          </form>
        </details>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  );
}
