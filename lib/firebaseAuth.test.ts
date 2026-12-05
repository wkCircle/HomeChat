import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  credential: vi.fn(),
  signInWithCredential: vi.fn(),
  signOut: vi.fn(),
  getIdToken: vi.fn(),
  requestAccessToken: vi.fn(),
  linkWithCredential: vi.fn(),
  reauthenticateWithCredential: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock('@firebase/app', () => ({
  getApp: vi.fn(),
  getApps: vi.fn(() => [{}]),
  initializeApp: vi.fn(),
}));

vi.mock('@firebase/auth', () => ({
  EmailAuthProvider: class {
    static PROVIDER_ID = 'password';
    static credential = vi.fn((email, password) => ({ email, password }));
  },
  GoogleAuthProvider: class {
    static credential = mocks.credential;
  },
  createUserWithEmailAndPassword: vi.fn(),
  getAuth: vi.fn(() => ({})),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithCredential: mocks.signInWithCredential,
  linkWithCredential: mocks.linkWithCredential,
  reauthenticateWithCredential: mocks.reauthenticateWithCredential,
  updatePassword: mocks.updatePassword,
  signOut: mocks.signOut,
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
  mocks.signOut.mockResolvedValue(undefined);
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID', 'public-client-id.apps.googleusercontent.com');
  Object.defineProperty(window, 'google', {
    configurable: true,
    value: {
      accounts: {
        oauth2: {
          initTokenClient: vi.fn((options) => {
            mocks.requestAccessToken.mockImplementation(() => options.callback({
              access_token: 'google-access-token',
            }));
            return { requestAccessToken: mocks.requestAccessToken };
          }),
        },
      },
    },
  });
});

it('always presents Google account selection before signing in', async () => {
  mocks.getIdToken.mockResolvedValue('provider-id-token');
  mocks.credential.mockReturnValue({ providerId: 'google.com' });
  mocks.signInWithCredential.mockResolvedValue({
    user: {
      emailVerified: true,
      getIdToken: mocks.getIdToken,
    },
  });
  const { signInWithGoogle } = await import('./firebaseAuth');

  await signInWithGoogle();

  expect(window.google?.accounts.oauth2.initTokenClient).toHaveBeenCalledWith(
    expect.objectContaining({ prompt: 'select_account' }),
  );
  expect(mocks.requestAccessToken).toHaveBeenCalledWith({ prompt: 'select_account' });
  expect(mocks.credential).toHaveBeenCalledWith(null, 'google-access-token');
});

it('does not wait for a Firebase redirect result', async () => {
  const { completeGoogleSignIn } = await import('./firebaseAuth');

  expect(await completeGoogleSignIn()).toBe(false);
});

it('requires the current password when changing an existing provider password', async () => {
  mocks.getIdToken.mockResolvedValue('provider-id-token');
  const user = {
    emailVerified: true,
    providerData: [{ providerId: 'password' }],
    getIdToken: mocks.getIdToken,
  };
  mocks.signInWithCredential.mockResolvedValue({ user });
  const { updatePasswordLogin } = await import('./firebaseAuth');

  await updatePasswordLogin('person@example.com', 'old-password', 'new-password');

  expect(mocks.reauthenticateWithCredential).toHaveBeenCalledWith(
    user,
    { email: 'person@example.com', password: 'old-password' },
  );
  expect(mocks.updatePassword).toHaveBeenCalledWith(user, 'new-password');
  expect(mocks.linkWithCredential).not.toHaveBeenCalled();
});

it('rejects an existing-password change without current password', async () => {
  mocks.getIdToken.mockResolvedValue('provider-id-token');
  const user = {
    emailVerified: true,
    providerData: [{ providerId: 'password' }],
    getIdToken: mocks.getIdToken,
  };
  mocks.signInWithCredential.mockResolvedValue({ user });
  const { updatePasswordLogin } = await import('./firebaseAuth');

  await expect(
    updatePasswordLogin('person@example.com', '', 'new-password'),
  ).rejects.toThrow('Enter your current password');
  expect(mocks.updatePassword).not.toHaveBeenCalled();
});
