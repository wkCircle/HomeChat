'use client';

import { useEffect, useRef, useState } from 'react';
import type { UserSettingsController } from '@/lib/useUserSettings';
import type { UserSettings } from '@/lib/types';
import {
  connectGoogleLogin,
  disconnectGoogleLogin,
  updatePasswordLogin,
} from '@/lib/firebaseAuth';
import { addEmailVerificationNotification } from '@/lib/notifications';

type Size = UserSettings['font_size'];
const SIZES: Size[] = ['small', 'medium', 'large'];
const SIZE_PX: Record<Size, string> = { small: '13px', medium: '15px', large: '17px' };

export function SettingsPanel({ preferences }: { preferences: UserSettingsController }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<'general' | 'tools' | 'account'>('general');
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [accountError, setAccountError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [googleActionPassword, setGoogleActionPassword] = useState('');
  const [googleAction, setGoogleAction] = useState<'connect' | 'disconnect' | null>(null);
  const [googleActionError, setGoogleActionError] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNotice, setAccountNotice] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const theme = preferences.settings?.theme ?? 'system';
  const size = preferences.settings?.font_size ?? 'medium';
  const disabled = preferences.isLoadingSettings || preferences.isSavingSettings || !preferences.settings;

  const openPanel = (nextSection: typeof section) => {
    setSection(nextSection);
    setOpen(true);
  };

  useEffect(() => {
    if (!open || section !== 'account') return;
    setAccountError('');
    void fetch('/api/auth/account', { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.detail || 'Account details could not be loaded');
        }
        return response.json() as Promise<AccountProfile>;
      })
      .then(setAccount)
      .catch((error: unknown) => {
        setAccountError(error instanceof Error ? error.message : 'Account details unavailable');
      });
  }, [open, section]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (dark: boolean) => root.classList.toggle('dark', dark);
    if (theme !== 'system') { apply(theme === 'dark'); return; }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    apply(media.matches);
    const change = (event: MediaQueryListEvent) => { apply(event.matches); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, [theme]);
  useEffect(() => { document.documentElement.style.fontSize = SIZE_PX[size]; }, [size]);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); return; }
      if (event.key !== 'Tab') return;
      const buttons = panel.current?.querySelectorAll<HTMLElement>(':is(button, select, [tabindex="0"]):not(:disabled)');
      if (!buttons?.length) return;
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('keydown', keyboard);
      document.body.style.overflow = previousOverflow;
      trigger.current?.focus();
    };
  }, [open]);

  const sizeIdx = SIZES.indexOf(size);
  const addPassword = async () => {
    if (!account) return;
    if (newPassword !== confirmPassword) {
      setAccountError('Passwords do not match.');
      return;
    }
    setAccountBusy(true);
    setAccountError('');
    setAccountNotice('');
    try {
      await updatePasswordLogin(account.email, currentPassword, newPassword);
      const addingFirstPassword = !account.password_connected;
      const message = currentPassword
        ? 'Password changed successfully.'
        : 'Password added. Check your inbox to verify the login email.';
      if (addingFirstPassword) await addEmailVerificationNotification();
      setAccountNotice(message);
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setAccount((profile) => profile ? { ...profile, password_connected: true } : profile);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'Password could not be added');
    } finally {
      setAccountBusy(false);
    }
  };

  const changeGoogle = async (connected: boolean) => {
    if (!account) return;
    if (!googleActionPassword) {
      setGoogleActionError('Enter your current password first.');
      return;
    }
    setAccountBusy(true);
    setGoogleActionError('');
    setAccountNotice('');
    try {
      if (connected) await disconnectGoogleLogin(account.email, googleActionPassword);
      else await connectGoogleLogin(account.email, googleActionPassword);
      setAccount((profile) => profile ? { ...profile, google_connected: !connected } : profile);
      const message = connected ? 'Google sign-in disconnected.' : 'Google sign-in connected.';
      setAccountNotice(message);
      setGoogleActionPassword('');
      setGoogleAction(null);
    } catch (error) {
      setGoogleActionError(
        error instanceof Error ? error.message : 'Google sign-in could not be updated',
      );
    } finally {
      setAccountBusy(false);
    }
  };

  return <>
    <button ref={trigger} type="button" onClick={() => openPanel('account')} title="Account" aria-label="Account"
      aria-haspopup="dialog" aria-expanded={open && section === 'account'}
      className="rounded p-1.5 text-gray-500 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:text-gray-400 dark:hover:bg-gray-700"><UserIcon /></button>
    {open && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-3 sm:items-center"
      onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="settings-title" tabIndex={-1}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl focus:outline-none dark:border-gray-700 dark:bg-gray-800">
        <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <h2 id="settings-title" className="font-semibold text-gray-900 dark:text-gray-100">Settings</h2>
          <button type="button" aria-label="Close settings" onClick={() => setOpen(false)} className="rounded px-2 py-1 text-gray-500 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-indigo-400 dark:text-gray-300 dark:hover:bg-gray-700">Close</button>
        </header>
        <div className="flex min-h-72">
          <nav aria-label="Settings sections" className="w-28 shrink-0 border-r border-gray-200 bg-gray-50 p-2 dark:border-gray-700 dark:bg-gray-900/30">
            {(['general', 'tools', 'account'] as const).map((item) => <button key={item} type="button"
              aria-current={section === item ? 'page' : undefined} onClick={() => setSection(item)}
              className={`mb-1 w-full rounded-md px-3 py-2 text-left text-sm capitalize focus-visible:ring-2 focus-visible:ring-indigo-400 ${section === item ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'}`}>{item}</button>)}
          </nav>
          <section aria-label={`${section} settings`} className="max-h-[70dvh] min-w-0 flex-1 overflow-y-auto p-4">
            {preferences.isLoadingSettings && <p role="status" className="mb-3 text-sm text-gray-500">Loading settings...</p>}
            {preferences.error && <div className="mb-3 text-sm text-red-600 dark:text-red-300"><p role="alert">{preferences.error}</p><button type="button" disabled={preferences.isLoadingSettings || preferences.isSavingSettings} onClick={() => void preferences.reloadSettings()} className="mt-1 underline">Retry loading settings</button></div>}
            {section === 'general' ? <>
              <label htmlFor="settings-theme" className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-200">Theme</label>
              <select id="settings-theme" value={theme} disabled={disabled} onChange={(event) => {
                const value = event.target.value;
                if (value === 'system' || value === 'light' || value === 'dark') void preferences.saveSettings({ theme: value });
              }} className="mb-5 w-full rounded border border-gray-300 bg-white px-2 py-2 text-sm text-gray-800 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100">
                <option value="system">System default</option><option value="light">Light</option><option value="dark">Dark</option>
              </select>
              <h3 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">Font size</h3>
              <div className="flex items-center gap-2">
                <button type="button" disabled={disabled || sizeIdx === 0} aria-label="Decrease font size" onClick={() => void preferences.saveSettings({ font_size: SIZES[Math.max(0, sizeIdx - 1)] })} className="h-8 w-8 rounded border border-gray-300 text-gray-600 disabled:opacity-30 dark:border-gray-600 dark:text-gray-200">-</button>
                <div className="flex flex-1 gap-1.5">{SIZES.map((value, index) => <button key={value} type="button" aria-label={value} aria-pressed={sizeIdx === index} disabled={disabled} onClick={() => void preferences.saveSettings({ font_size: value })} className={`h-3 flex-1 rounded-full focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${index === sizeIdx ? 'bg-indigo-500' : 'bg-gray-200 dark:bg-gray-600'}`} />)}</div>
                <button type="button" disabled={disabled || sizeIdx === SIZES.length - 1} aria-label="Increase font size" onClick={() => void preferences.saveSettings({ font_size: SIZES[Math.min(SIZES.length - 1, sizeIdx + 1)] })} className="h-8 w-8 rounded border border-gray-300 text-gray-600 disabled:opacity-30 dark:border-gray-600 dark:text-gray-200">+</button>
              </div><p className="mt-2 text-center text-xs capitalize text-gray-500 dark:text-gray-400">{size}</p>
            </> : section === 'tools' ? <>
              <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">Default tools</h3>
              <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">Defaults apply to new chats and chats without an explicit choice. Existing chat choices stay unchanged.</p>
              {preferences.tools.map((tool) => <div key={tool.id} className="mb-4 flex items-start justify-between gap-3">
                <div><span className="text-sm font-medium text-gray-900 dark:text-gray-100">{tool.label}</span><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{tool.description}</p></div>
                <button type="button" role="switch" aria-label={`Default ${tool.label}`} aria-checked={preferences.settings?.tool_defaults[tool.id] === true} disabled={disabled}
                  onClick={() => void preferences.saveSettings({ tool_defaults: { [tool.id]: !preferences.settings?.tool_defaults[tool.id] } })}
                  className={`relative h-6 w-11 shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-50 ${preferences.settings?.tool_defaults[tool.id] ? 'bg-indigo-500' : 'bg-gray-300 dark:bg-gray-600'}`}><span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${preferences.settings?.tool_defaults[tool.id] ? 'translate-x-5' : ''}`} /></button>
              </div>)}
            </> : <>
              <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-gray-100">Account</h3>
              {accountError && <p role="alert" className="mb-3 text-sm text-red-600">{accountError}</p>}
              {accountNotice && <p role="status" className="mb-3 text-sm text-green-700 dark:text-green-400">{accountNotice}</p>}
              {!account && !accountError && <p role="status" className="text-sm text-gray-500">Loading account...</p>}
              {account && <>
                <dl className="space-y-3 text-sm">
                  <div><dt className="text-gray-500">Name</dt><dd className="text-gray-900 dark:text-gray-100">{account.display_name}</dd></div>
                  <div><dt className="text-gray-500">Email</dt><dd className="break-all text-gray-900 dark:text-gray-100">{account.email}</dd></div>
                  <div><dt className="text-gray-500">Status</dt><dd className="text-gray-900 dark:text-gray-100">{account.is_active ? 'Active' : 'Inactive'}</dd></div>
                </dl>
                <details className="mt-4 text-xs text-gray-500">
                  <summary className="cursor-pointer">Technical details</summary>
                  <p className="mt-2 break-all">HomeAI user ID: {account.user_id}</p>
                  <p>Created: {new Date(account.created_at).toLocaleString()}</p>
                </details>
                <div className="mt-6 border-t border-gray-200 pt-4 dark:border-gray-700">
                  <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">Sign-in methods</h4>
                  <div className="mt-3 space-y-3">
                    <div className="flex items-center justify-between gap-3 rounded-md border border-gray-200 p-3 dark:border-gray-700">
                      <div><p className="text-sm font-medium">Google</p><p className="text-xs text-gray-500">{account.google_connected ? 'Connected' : 'Not connected'}</p></div>
                      <button type="button" disabled={accountBusy || (!account.password_connected && account.google_connected)} onClick={() => {
                        setGoogleAction(account.google_connected ? 'disconnect' : 'connect');
                        setGoogleActionError('');
                      }} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-gray-600">{account.google_connected ? 'Disconnect' : 'Connect'}</button>
                    </div>
                    <div className="rounded-md border border-gray-200 p-3 dark:border-gray-700">
                      <p className="text-sm font-medium">Email/password</p>
                      <p className="text-xs text-gray-500">{account.password_connected ? 'Connected' : 'Not connected'}</p>
                    </div>
                    {googleAction && <div className="mt-3 rounded-md border border-indigo-200 bg-indigo-50 p-3 dark:border-indigo-900 dark:bg-indigo-950">
                      <p className="text-sm font-medium">{googleAction === 'disconnect' ? 'Confirm Google disconnection' : 'Connect Google'}</p>
                      <label className="mt-2 block text-sm">Current password<input type="password" autoComplete="current-password" value={googleActionPassword} onChange={(event) => setGoogleActionPassword(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-2 dark:border-gray-600 dark:bg-gray-700" /></label>
                      {googleActionError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-300">{googleActionError}</p>}
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={accountBusy || !googleActionPassword} onClick={() => void changeGoogle(googleAction === 'disconnect')} className="rounded-md bg-indigo-500 px-3 py-1.5 text-sm text-white disabled:opacity-50">Confirm {googleAction}</button>
                        <button type="button" disabled={accountBusy} onClick={() => { setGoogleAction(null); setGoogleActionPassword(''); setGoogleActionError(''); }} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm dark:border-gray-600">Cancel</button>
                      </div>
                    </div>}
                  </div>
                  {account.google_connected && !account.password_connected && <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">Add email/password login before disconnecting Google.</p>}
                </div>
                <div className="mt-6 border-t border-gray-200 pt-4 dark:border-gray-700">
                  <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">Email/password login</h4>
                  <p className="mt-1 text-xs text-gray-500">Add a password or change an existing password after confirming the current one.</p>
                  <label className="mt-3 block text-sm">Current password (leave blank only when adding your first password)<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-2 dark:border-gray-600 dark:bg-gray-700" /></label>
                  <label className="mt-3 block text-sm">New password<input type="password" minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-2 dark:border-gray-600 dark:bg-gray-700" /></label>
                  <label className="mt-3 block text-sm">Confirm password<input type="password" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-2 py-2 dark:border-gray-600 dark:bg-gray-700" /></label>
                  <button type="button" disabled={accountBusy || newPassword.length < 6 || confirmPassword.length < 6 || (account.password_connected && !currentPassword)} onClick={() => void addPassword()} className="mt-3 rounded-md bg-indigo-500 px-3 py-2 text-sm text-white disabled:opacity-50">{account.password_connected ? 'Change password' : 'Add password'}</button>
                </div>
              </>}
            </>}
            {preferences.isSavingSettings && <p role="status" className="mt-3 text-xs text-gray-500">Saving settings...</p>}
          </section>
        </div>
      </div>
    </div>}
  </>;
}

type AccountProfile = {
  user_id: string;
  username: string;
  email: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
  google_connected: boolean;
  password_connected: boolean;
};

function UserIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 21a7 7 0 0 1 14 0" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
