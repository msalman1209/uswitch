'use client';

const TOKEN_KEYS = ['nexgen_token', 'uswitch_token'] as const;
const USER_KEYS = ['nexgen_user', 'uswitch_user'] as const;

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  for (const key of TOKEN_KEYS) {
    const val = localStorage.getItem(key);
    if (val && val !== 'undefined' && val !== 'null') return val;
  }
  return null;
}

export function getStoredUser<T = Record<string, unknown>>(): T | null {
  if (typeof window === 'undefined') return null;
  for (const key of USER_KEYS) {
    const raw = localStorage.getItem(key);
    if (!raw || raw === 'undefined' || raw === 'null') continue;
    try {
      return JSON.parse(raw) as T;
    } catch {
      clearAuthSession();
      return null;
    }
  }
  return null;
}

export function setAuthSession(token: string, user: unknown): void {
  if (typeof window === 'undefined') return;
  for (const key of TOKEN_KEYS) {
    localStorage.setItem(key, token);
  }
  const serialized = JSON.stringify(user);
  for (const key of USER_KEYS) {
    localStorage.setItem(key, serialized);
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  for (const key of [...TOKEN_KEYS, ...USER_KEYS]) {
    localStorage.removeItem(key);
  }
}

/**
 * Ensures redirect targets remain internal app paths.
 */
export function getSafeRedirectPath(raw: string | null, fallback = '/dashboard'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return fallback;
  }
  return raw;
}

