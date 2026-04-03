/**
 * UI integration tests: Member data async rendering contracts.
 * Validates that getMembers/searchMembers/getMemberById are properly async
 * and return correct data for different roles.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import { getMembers, searchMembers, getMemberById } from '../src/layers/application-services/member-service.js';

describe('Member data async rendering', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('getMembers returns a Promise', async () => {
    await signIn('admin', 'admin123');
    const result = getMembers();
    expect(result).toBeInstanceOf(Promise);
  });

  it('getMembers resolves to array for admin', async () => {
    await signIn('admin', 'admin123');
    const members = await getMembers();
    expect(Array.isArray(members)).toBe(true);
    expect(members.length).toBe(6);
  });

  it('members have all required fields for rendering', async () => {
    await signIn('admin', 'admin123');
    const members = await getMembers();
    const m = members[0];
    expect(m).toHaveProperty('firstName');
    expect(m).toHaveProperty('lastName');
    expect(m).toHaveProperty('tier');
    expect(m).toHaveProperty('status');
    expect(m).toHaveProperty('points');
    expect(m).toHaveProperty('riskFlags');
    // storedValue may be a number or null (if encryption fails)
    expect(m).toHaveProperty('storedValue');
  });

  it('getMembers returns empty array when not signed in', async () => {
    const members = await getMembers();
    expect(members).toEqual([]);
  });

  it('searchMembers is async and filters correctly', async () => {
    await signIn('admin', 'admin123');
    const results = await searchMembers('Premium');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((m) => m.tier === 'Premium')).toBe(true);
  });

  it('getMemberById is async and returns member with scope check', async () => {
    await signIn('admin', 'admin123');
    const { member, error } = await getMemberById('mbr-001');
    expect(error).toBeNull();
    expect(member.firstName).toBe('John');
  });

  it('Coach sees limited scope', async () => {
    await signIn('coach', 'coach123');
    const members = await getMembers();
    expect(members.length).toBeGreaterThan(0);
    expect(members.every((m) => m.tenantId === 'tenant-a')).toBe(true);
  });

  it('loading state: empty array during not-signed-in simulates empty state', async () => {
    // No sign in - UI would show "No members" or loading
    const members = await getMembers();
    expect(members.length).toBe(0);
  });

  it('user switch shows different member set', async () => {
    await signIn('admin', 'admin123');
    const aMembers = await getMembers();
    signOut();
    await signIn('admin_b', 'admin123');
    const bMembers = await getMembers();
    expect(aMembers.every((m) => m.tenantId === 'tenant-a')).toBe(true);
    expect(bMembers.every((m) => m.tenantId === 'tenant-b')).toBe(true);
  });
});
