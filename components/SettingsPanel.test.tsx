import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserSettingsController } from '@/lib/useUserSettings';
import { SettingsPanel } from './SettingsPanel';

const updatePassword = vi.hoisted(() => vi.fn());
const connectGoogle = vi.hoisted(() => vi.fn());
const disconnectGoogle = vi.hoisted(() => vi.fn());
vi.mock('@/lib/firebaseAuth', () => ({
  updatePasswordLogin: updatePassword,
  connectGoogleLogin: connectGoogle,
  disconnectGoogleLogin: disconnectGoogle,
}));

function controller(overrides: Partial<UserSettingsController> = {}): UserSettingsController {
  return {
    settings: { theme: 'dark', font_size: 'large', tool_defaults: { web_search: false }, created_at: null, updated_at: null },
    tools: [{ id: 'web_search', label: 'Web search', description: 'Search public sources.', kind: 'provider', provider: 'openai' }],
    isLoadingSettings: false, isSavingSettings: false, error: null,
    saveSettings: vi.fn(async () => true), reloadSettings: vi.fn(async () => {}), isSaving: () => false,
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { vi.unstubAllGlobals(); document.documentElement.classList.remove('dark'); document.documentElement.style.fontSize = ''; });

describe('SettingsPanel', () => {
  it('renders confirmed General values and saves partial global tool defaults', () => {
    const preferences = controller();
    render(<SettingsPanel preferences={preferences} />);
    expect(document.documentElement).toHaveClass('dark');
    expect(document.documentElement.style.fontSize).toBe('17px');
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(screen.getByRole('button', { name: 'general' }));
    expect(screen.getByRole('combobox', { name: 'Theme' })).toHaveValue('dark');
    fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), { target: { value: 'light' } });
    expect(preferences.saveSettings).toHaveBeenCalledWith({ theme: 'light' });
    fireEvent.click(screen.getByRole('button', { name: 'Decrease font size' }));
    expect(preferences.saveSettings).toHaveBeenCalledWith({ font_size: 'medium' });
    fireEvent.click(screen.getByRole('button', { name: 'tools' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Default Web search' }));
    expect(preferences.saveSettings).toHaveBeenCalledWith({ tool_defaults: { web_search: true } });
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.queryByText(/execution is not active/i)).not.toBeInTheDocument();
  });

  it('traps keyboard focus, dismisses with Escape and restores scroll/focus', () => {
    document.body.style.overflow = 'auto';
    render(<SettingsPanel preferences={controller()} />);
    const trigger = screen.getByRole('button', { name: 'Account' });
    trigger.focus(); fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'general' }));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close settings' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'large' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe('auto');
    document.body.style.overflow = '';
  });

  it('disables unknown or pending settings and exposes an explicit retry', () => {
    const preferences = controller({ settings: null, error: 'Settings unavailable' });
    const { rerender } = render(<SettingsPanel preferences={preferences} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    fireEvent.click(screen.getByRole('button', { name: 'general' }));
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Settings unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading settings' }));
    expect(preferences.reloadSettings).toHaveBeenCalledOnce();
    rerender(<SettingsPanel preferences={controller({ isSavingSettings: true })} />);
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Saving settings');
    fireEvent.click(screen.getByRole('button', { name: 'tools' }));
    expect(screen.getByRole('switch')).toBeDisabled();
  });

  it('opens account details and adds a password to the linked Google identity', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      user_id: '22222222-2222-4222-8222-222222222222',
      username: 'Alice',
      email: 'alice@example.test',
      display_name: 'Alice Example',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      google_connected: true,
      password_connected: false,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })));
    updatePassword.mockResolvedValue(undefined);
    render(<SettingsPanel preferences={controller()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(await screen.findByText('alice@example.test')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'correct-password' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'correct-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add password' }));

    expect(updatePassword).toHaveBeenCalledWith(
      'alice@example.test',
      '',
      'correct-password',
    );
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('homeai:notifications') || '[]')).toEqual([
      expect.objectContaining({
        message: 'Password login added. Check your inbox to verify the login email.',
      }),
    ]));
  });

  it('confirms Google disconnection beside the action with the current password', async () => {
    disconnectGoogle.mockResolvedValue(undefined);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      user_id: '22222222-2222-4222-8222-222222222222',
      username: 'Alice',
      email: 'alice@example.test',
      display_name: 'Alice Example',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      google_connected: true,
      password_connected: true,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    render(<SettingsPanel preferences={controller()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    await screen.findByText('alice@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'current-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm disconnect' }));

    await vi.waitFor(() => expect(disconnectGoogle).toHaveBeenCalledWith(
      'alice@example.test',
      'current-password',
    ));
  });
});
