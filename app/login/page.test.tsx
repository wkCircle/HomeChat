import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import LoginPage from './page';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  registerWithEmail: vi.fn(),
  linkEmailIdentity: vi.fn(),
  linkGoogleIdentity: vi.fn(),
  requestPasswordReset: vi.fn(),
  signInWithEmail: vi.fn(),
  signInWithGoogle: vi.fn(),
  completeGoogleSignIn: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../../lib/firebaseAuth', () => ({
  registerWithEmail: mocks.registerWithEmail,
  linkEmailIdentity: mocks.linkEmailIdentity,
  linkGoogleIdentity: mocks.linkGoogleIdentity,
  requestPasswordReset: mocks.requestPasswordReset,
  signInWithEmail: mocks.signInWithEmail,
  signInWithGoogle: mocks.signInWithGoogle,
  completeGoogleSignIn: mocks.completeGoogleSignIn,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.completeGoogleSignIn.mockResolvedValue(false);
});

it('starts Google redirect sign-in through the Firebase integration', async () => {
  mocks.signInWithGoogle.mockResolvedValue(undefined);
  render(<LoginPage />);

  await userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

  await waitFor(() => expect(mocks.signInWithGoogle).toHaveBeenCalledOnce());
  expect(mocks.push).toHaveBeenCalledWith('/chatbot');
});

it('completes a returned Google redirect and enters HomeAI', async () => {
  mocks.completeGoogleSignIn.mockResolvedValue(true);
  render(<LoginPage />);

  await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/chatbot'));
});

it('requires email verification after Firebase registration', async () => {
  mocks.registerWithEmail.mockResolvedValue(undefined);
  render(<LoginPage />);

  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  await userEvent.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct-password');
  await userEvent.click(
    screen.getByRole('button', { name: 'Register and send verification email' }),
  );

  expect(await screen.findByText(/Verification email sent/i)).toBeInTheDocument();
  expect(mocks.registerWithEmail).toHaveBeenCalledWith('person@example.com', 'correct-password');
  expect(mocks.signInWithEmail).not.toHaveBeenCalled();
});

it('shows HomeAI access denial without entering the chat application', async () => {
  mocks.signInWithEmail.mockRejectedValue(new Error('HomeAI account is not linked'));
  render(<LoginPage />);

  await userEvent.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct-password');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with email' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('HomeAI account is not linked');
  expect(mocks.push).not.toHaveBeenCalled();
});

it('can link Google after proving the existing HomeAI password', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response('{}', { status: 200 })),
  );
  mocks.linkGoogleIdentity.mockResolvedValue(undefined);
  render(<LoginPage />);

  await userEvent.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct-password');
  await userEvent.click(screen.getByText('Existing HomeAI password account'));
  await userEvent.click(screen.getByRole('button', { name: 'Sign in and connect Google' }));

  await waitFor(() => expect(mocks.linkGoogleIdentity).toHaveBeenCalledOnce());
  expect(fetch).toHaveBeenCalledWith(
    '/api/auth/login',
    expect.objectContaining({ method: 'POST', credentials: 'include' }),
  );
  expect(mocks.push).toHaveBeenCalledWith('/chatbot');
  vi.unstubAllGlobals();
});

it('delegates forgotten-password recovery to Identity Platform', async () => {
  mocks.requestPasswordReset.mockResolvedValue(undefined);
  render(<LoginPage />);

  await userEvent.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));

  expect(mocks.requestPasswordReset).toHaveBeenCalledWith('person@example.com');
  expect(await screen.findByText(/reset email has been sent/i)).toBeInTheDocument();
});

it('can link the Firebase email identity to an existing HomeAI account', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response('{}', { status: 200 })),
  );
  mocks.linkEmailIdentity.mockResolvedValue(undefined);
  render(<LoginPage />);

  await userEvent.type(screen.getByRole('textbox', { name: /email/i }), 'person@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct-password');
  await userEvent.click(screen.getByText('Existing HomeAI password account'));
  await userEvent.type(
    screen.getByLabelText('Identity Platform email password'),
    'provider-password',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Sign in and connect email identity' }));

  await waitFor(() => expect(mocks.linkEmailIdentity).toHaveBeenCalledWith(
    'person@example.com',
    'provider-password',
  ));
  expect(mocks.push).toHaveBeenCalledWith('/chatbot');
  vi.unstubAllGlobals();
});
