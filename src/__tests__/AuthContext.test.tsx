import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth, oauthRedirectUrl } from '../context/AuthContext';

interface OAuthArgs {
  provider: string;
  options: { redirectTo: string };
}

interface SignUpArgs {
  email: string;
  password: string;
  options: { emailRedirectTo: string };
}

const { signInWithOAuthMock, signUpMock, onAuthStateChangeMock } = vi.hoisted(() => ({
  signInWithOAuthMock: vi.fn<(args: OAuthArgs) => Promise<{ data: unknown; error: unknown }>>(
    () => Promise.resolve({ data: {}, error: null }),
  ),
  signUpMock: vi.fn<(args: SignUpArgs) => Promise<{ data: unknown; error: unknown }>>(
    () => Promise.resolve({ data: {}, error: null }),
  ),
  onAuthStateChangeMock: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithOAuth: signInWithOAuthMock,
      signUp: signUpMock,
      onAuthStateChange: onAuthStateChangeMock,
    },
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

function setUrl(url: string) {
  window.history.replaceState(null, '', url);
}

describe('oauthRedirectUrl', () => {
  it('drops a bare trailing # so Supabase does not build "##access_token"', () => {
    expect(oauthRedirectUrl('https://user.github.io/Leave-Calendar/#'))
      .toBe('https://user.github.io/Leave-Calendar/');
  });

  it('drops any leftover fragment', () => {
    expect(oauthRedirectUrl('https://user.github.io/Leave-Calendar/#access_token=stale'))
      .toBe('https://user.github.io/Leave-Calendar/');
  });

  it('keeps the query string so invite links still work', () => {
    expect(oauthRedirectUrl('https://user.github.io/Leave-Calendar/?join=abc123'))
      .toBe('https://user.github.io/Leave-Calendar/?join=abc123');
  });
});

describe('AuthProvider', () => {
  beforeEach(() => {
    signInWithOAuthMock.mockClear();
    onAuthStateChangeMock.mockReset();
    onAuthStateChangeMock.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('signs in with a fragment-free redirectTo even when the page URL ends in #', async () => {
    setUrl('/Leave-Calendar/#');

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.signInWithGoogle();
    });

    const { options } = signInWithOAuthMock.mock.calls[0][0];
    expect(options.redirectTo).not.toContain('#');
    expect(options.redirectTo).toBe(`${window.location.origin}/Leave-Calendar/`);
  });

  it('keeps the invite query string in the email sign-up confirmation redirect', async () => {
    setUrl('/Leave-Calendar/?join=abc123');
    signUpMock.mockClear();

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.signUpWithEmail('a@b.com', 'secret1');
    });

    expect(signUpMock.mock.calls[0][0].options.emailRedirectTo)
      .toBe(`${window.location.origin}/Leave-Calendar/?join=abc123`);
  });

  it('strips a bare "#" left behind by a previous login', () => {
    setUrl('/Leave-Calendar/#');
    expect(window.location.href.endsWith('#')).toBe(true);

    renderHook(() => useAuth(), { wrapper });

    expect(window.location.hash).toBe('');
    expect(window.location.href.endsWith('#')).toBe(false);
  });

  it('leaves a real auth fragment untouched so the session can be parsed', () => {
    setUrl('/Leave-Calendar/#access_token=abc&refresh_token=def');
    const before = window.location.href;

    renderHook(() => useAuth(), { wrapper });

    expect(window.location.href).toBe(before);
  });

  it('leaves the query string alone when stripping the hash', () => {
    setUrl('/Leave-Calendar/?join=abc123#');

    renderHook(() => useAuth(), { wrapper });

    expect(window.location.search).toBe('?join=abc123');
    expect(window.location.href.endsWith('#')).toBe(false);
  });
});
