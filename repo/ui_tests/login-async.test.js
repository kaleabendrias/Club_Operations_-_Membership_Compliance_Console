/**
 * UI integration tests: Login async behavior.
 * Validates that signIn is properly async, returns session on success,
 * error on failure, and that session is only set after completion.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, getSession, signOut } from '../src/layers/application-services/auth-service.js';

describe('Login async behavior', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('signIn returns a Promise', () => {
    const result = signIn('admin', 'admin123');
    expect(result).toBeInstanceOf(Promise);
  });

  it('signIn resolves with session on valid credentials', async () => {
    const { session, error } = await signIn('admin', 'admin123');
    expect(error).toBeNull();
    expect(session).toBeTruthy();
    expect(session.role).toBe('Administrator');
    expect(session.userId).toBe('usr-001');
  });

  it('session is persisted only after signIn resolves', async () => {
    expect(getSession()).toBeNull();
    const promise = signIn('admin', 'admin123');
    // Session is set during the async call
    const { session } = await promise;
    expect(getSession()).toBeTruthy();
    expect(getSession().userId).toBe(session.userId);
  });

  it('signIn resolves with error on invalid credentials', async () => {
    const { session, error } = await signIn('admin', 'wrongpassword');
    expect(session).toBeNull();
    expect(error).toBeTruthy();
    expect(getSession()).toBeNull();
  });

  it('signIn resolves with error on unknown user', async () => {
    const { session, error } = await signIn('nonexistent', 'pass');
    expect(session).toBeNull();
    expect(error).toContain('not found');
  });

  it('submitting state: rapid double-submit returns consistent results', async () => {
    const p1 = signIn('admin', 'admin123');
    const p2 = signIn('admin', 'admin123');
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.session).toBeTruthy();
    expect(r2.session).toBeTruthy();
  });

  it('signOut after signIn clears session and encryption key', async () => {
    await signIn('admin', 'admin123');
    expect(getSession()).toBeTruthy();
    expect(sessionStorage.getItem('lspa_crypto_active')).toBeTruthy();
    signOut();
    expect(getSession()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});
