/**
 * UI integration tests: Session isolation and state cleanup.
 * Validates that sign-out and user switching fully isolate state.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut, getSession } from '../src/layers/application-services/auth-service.js';
import { getMembers } from '../src/layers/application-services/member-service.js';
import { hasKey } from '../src/layers/persistence-adapters/crypto-adapter.js';

describe('Session isolation', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('sign-out clears session from storage', async () => {
    await signIn('admin', 'admin123');
    expect(getSession()).toBeTruthy();
    signOut();
    expect(getSession()).toBeNull();
  });

  it('sign-out clears encryption key', async () => {
    await signIn('admin', 'admin123');
    expect(hasKey()).toBe(true);
    signOut();
    expect(hasKey()).toBe(false);
  });

  it('sign-out clears all sessionStorage', async () => {
    await signIn('admin', 'admin123');
    sessionStorage.setItem('custom_state', 'sensitive');
    signOut();
    expect(sessionStorage.length).toBe(0);
  });

  it('user switch shows different tenant data', async () => {
    await signIn('admin', 'admin123');
    const tenantA = await getMembers();
    expect(tenantA.every((m) => m.tenantId === 'tenant-a')).toBe(true);

    signOut();

    await signIn('admin_b', 'admin123');
    const tenantB = await getMembers();
    expect(tenantB.every((m) => m.tenantId === 'tenant-b')).toBe(true);
  });

  it('no data accessible after sign-out without new sign-in', async () => {
    await signIn('admin', 'admin123');
    signOut();
    const members = await getMembers();
    expect(members).toEqual([]);
  });

  it('role downgrade shows reduced access', async () => {
    await signIn('admin', 'admin123');
    const adminMembers = await getMembers();
    signOut();

    await signIn('coach', 'coach123');
    const coachMembers = await getMembers();
    // Coach sees fewer or equal members due to scope restriction
    expect(coachMembers.length).toBeLessThanOrEqual(adminMembers.length);
  });
});
