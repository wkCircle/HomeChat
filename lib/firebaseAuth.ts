import { getApp, getApps, initializeApp } from '@firebase/app';
import {
  GoogleAuthProvider,
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  updatePassword,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signInWithCredential,
  linkWithCredential,
  unlink,
  signOut,
} from '@firebase/auth';

type GoogleTokenClient = {
  requestAccessToken(options: { prompt: string }): void;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(options: {
            client_id: string;
            scope: string;
            prompt: string;
            callback: (response: { access_token?: string; error?: string }) => void;
            error_callback: (error: { type?: string }) => void;
          }): GoogleTokenClient;
        };
      };
    };
  }
}

function firebaseConfig() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  };
  if (Object.values(config).some((value) => !value)) {
    throw new Error('Firebase web configuration is missing');
  }
  return config;
}

function auth() {
  return getAuth(getApps().length > 0 ? getApp() : initializeApp(firebaseConfig()));
}

let googleScriptPromise: Promise<void> | undefined;

function googleIdentityServices(): Promise<void> {
  if (window.google?.accounts.oauth2) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google Identity Services could not be loaded'));
    document.head.appendChild(script);
  });
  return googleScriptPromise;
}

async function selectGoogleAccessToken(): Promise<string> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) throw new Error('Google OAuth client is not configured');
  await googleIdentityServices();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: (response) => {
        if (response.access_token) resolve(response.access_token);
        else reject(new Error(response.error || 'Google sign-in failed'));
      },
      error_callback: (error) => {
        reject(new Error(error.type === 'popup_closed' ? 'Google sign-in was cancelled' : 'Google sign-in failed'));
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

async function exchangeFirebaseSession(idToken: string): Promise<void> {
  const response = await fetch('/api/auth/google/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ id_token: idToken }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || 'HomeAI session could not be created');
  }
}

async function verifiedGoogleIdToken(): Promise<string> {
  const firebaseAuth = auth();
  const credential = await signInWithCredential(
    firebaseAuth,
    GoogleAuthProvider.credential(null, await selectGoogleAccessToken()),
  );
  if (!credential.user.emailVerified) {
    await signOut(firebaseAuth);
    throw new Error('Google account email is not verified');
  }
  const idToken = await credential.user.getIdToken(true);
  void signOut(firebaseAuth).catch(() => undefined);
  return idToken;
}

async function verifiedEmailIdToken(email: string, password: string): Promise<string> {
  const firebaseAuth = auth();
  const credential = await signInWithEmailAndPassword(firebaseAuth, email, password);
  if (!credential.user.emailVerified) {
    await signOut(firebaseAuth);
    throw new Error('Verify your email, then sign in again. You can resend the email below.');
  }
  const idToken = await credential.user.getIdToken(true);
  await signOut(firebaseAuth);
  return idToken;
}

async function linkFirebaseIdentity(
  idToken: string,
  provider?: 'google.com' | 'password',
): Promise<void> {
  const response = await fetch('/api/auth/google/link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ id_token: idToken, provider }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || 'Identity could not be linked');
  }
}

export async function registerWithEmail(email: string, password: string): Promise<void> {
  const firebaseAuth = auth();
  const credential = await createUserWithEmailAndPassword(firebaseAuth, email, password);
  await reserveVerificationEmail(await credential.user.getIdToken(true));
  await sendEmailVerification(credential.user);
  await signOut(firebaseAuth);
}

async function reserveVerificationEmail(idToken: string): Promise<number> {
  const response = await fetch('/api/auth/verification/resend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ id_token: idToken }),
  });
  if (!response.ok) {
    const retryAfter = Number(response.headers.get('retry-after') || '60');
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.detail || 'Verification email could not be requested');
    Object.assign(error, { retryAfter });
    throw error;
  }
  const body = await response.json();
  return Number(body.retry_after_seconds || 60);
}

export async function resendVerificationEmail(
  email: string,
  password: string,
): Promise<number> {
  const firebaseAuth = auth();
  const credential = await signInWithEmailAndPassword(firebaseAuth, email, password);
  if (credential.user.emailVerified) {
    await signOut(firebaseAuth);
    throw new Error('This email is already verified. Please sign in normally.');
  }
  try {
    const cooldown = await reserveVerificationEmail(await credential.user.getIdToken(true));
    await sendEmailVerification(credential.user);
    return cooldown;
  } finally {
    await signOut(firebaseAuth);
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth(), email);
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await exchangeFirebaseSession(await verifiedEmailIdToken(email, password));
}

export async function signInWithGoogle(): Promise<void> {
  await exchangeFirebaseSession(await verifiedGoogleIdToken());
}

export async function completeGoogleSignIn(): Promise<boolean> {
  return false;
}

export async function updatePasswordLogin(
  email: string,
  currentPassword: string,
  password: string,
): Promise<void> {
  const firebaseAuth = auth();
  if (currentPassword) {
    const emailCredential = await signInWithEmailAndPassword(
      firebaseAuth,
      email,
      currentPassword,
    );
    try {
      await reauthenticateWithCredential(
        emailCredential.user,
        EmailAuthProvider.credential(email, currentPassword),
      );
      await updatePassword(emailCredential.user, password);
    } finally {
      void signOut(firebaseAuth).catch(() => undefined);
    }
    return;
  }

  const credential = await signInWithCredential(
    firebaseAuth,
    GoogleAuthProvider.credential(null, await selectGoogleAccessToken()),
  );
  const user = credential.user;
  try {
    await linkFirebaseIdentity(await user.getIdToken(true));
    await linkWithCredential(user, EmailAuthProvider.credential(email, password));
    await sendEmailVerification(user);
    await linkFirebaseIdentity(await user.getIdToken(true), 'password');
  } finally {
    void signOut(firebaseAuth).catch(() => undefined);
  }
}

export async function connectGoogleLogin(
  email: string,
  currentPassword: string,
): Promise<void> {
  if (!currentPassword) throw new Error('Enter your current password first.');
  const firebaseAuth = auth();
  const emailCredential = await signInWithEmailAndPassword(
    firebaseAuth,
    email,
    currentPassword,
  );
  try {
    const googleCredential = GoogleAuthProvider.credential(
      null,
      await selectGoogleAccessToken(),
    );
    const linkedCredential = await linkWithCredential(
      emailCredential.user,
      googleCredential,
    );
    await linkFirebaseIdentity(
      await linkedCredential.user.getIdToken(true),
      'google.com',
    );
  } finally {
    void signOut(firebaseAuth).catch(() => undefined);
  }
}

export async function disconnectGoogleLogin(
  email: string,
  currentPassword: string,
): Promise<void> {
  if (!currentPassword) throw new Error('Enter your current password first.');
  const firebaseAuth = auth();
  const credential = await signInWithEmailAndPassword(
    firebaseAuth,
    email,
    currentPassword,
  );
  const user = credential.user;
  try {
    const providers = user.providerData.map((provider) => provider.providerId);
    if (!providers.includes(GoogleAuthProvider.PROVIDER_ID)) {
      throw new Error('Google is not connected to this account.');
    }
    if (!providers.includes(EmailAuthProvider.PROVIDER_ID)) {
      throw new Error('Add email/password login before disconnecting Google.');
    }
    if (providers.length < 2) throw new Error('The last sign-in method cannot be disconnected.');
    await unlink(user, GoogleAuthProvider.PROVIDER_ID);
    const response = await fetch('/api/auth/google/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id_token: await user.getIdToken(true) }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.detail || 'Google could not be disconnected');
    }
  } finally {
    void signOut(firebaseAuth).catch(() => undefined);
  }
}
