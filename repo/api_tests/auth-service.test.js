import { describe, it, expect, beforeEach } from 'vitest';
import {
  signIn, signOut, getSession, checkPermission, checkScope,
  authorize, currentPermissions, getSigningKey, listKeyIds, ROLES,
} from '../src/layers/application-services/auth-service.js';
import { readAll as readAuditLog } from '../src/layers/persistence-adapters/audit-log-adapter.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('auth-service API', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  describe('signIn', () => {
    it('signs in with valid credentials', async () => {
      const { session, error } = await signIn('admin', 'admin123');
      expect(error).toBeNull();
      expect(session.role).toBe('Administrator');
      expect(session.tenantId).toBe('tenant-a');
    });
    it('rejects wrong password', async () => {
      const { session, error } = await signIn('admin', 'wrong');
      expect(session).toBeNull();
      expect(error).toBeTruthy();
    });
    it('rejects unknown user', async () => {
      const { session } = await signIn('nobody', 'pass');
      expect(session).toBeNull();
    });
    it('persists session', async () => {
      await signIn('admin', 'admin123');
      expect(getSession()).toBeTruthy();
      expect(getSession().userId).toBe('usr-001');
    });
    it('derives encryption key on sign-in', async () => {
      await signIn('admin', 'admin123');
      expect(sessionStorage.getItem('lspa_crypto_active')).toBeTruthy();
    });
  });

  describe('signOut', () => {
    it('clears session and crypto key', async () => {
      await signIn('admin', 'admin123');
      await signOut();
      expect(getSession()).toBeNull();
      expect(sessionStorage.getItem('lspa_crypto_active')).toBeNull();
    });
    it('clears all sessionStorage', async () => {
      await signIn('admin', 'admin123');
      sessionStorage.setItem('custom', 'data');
      await signOut();
      expect(sessionStorage.length).toBe(0);
    });
  });

  describe('checkPermission', () => {
    it('returns true for allowed action', async () => {
      await signIn('admin', 'admin123');
      expect(checkPermission('member:read')).toBe(true);
      expect(checkPermission('risk:override')).toBe(true);
    });
    it('returns false when not signed in', () => {
      expect(checkPermission('member:read')).toBe(false);
    });
    it('Coach cannot write members', async () => {
      await signIn('coach', 'coach123');
      expect(checkPermission('member:write')).toBe(false);
    });
  });

  describe('authorize (combined permission+scope)', () => {
    it('allows admin for own tenant entity', async () => {
      await signIn('admin', 'admin123');
      const r = authorize('member:read', { tenantId: 'tenant-a', locationId: 'loc-main' });
      expect(r.allowed).toBe(true);
    });
    it('denies cross-tenant entity', async () => {
      await signIn('admin', 'admin123');
      const r = authorize('member:read', { tenantId: 'tenant-b' });
      expect(r.allowed).toBe(false);
    });
    it('denies when not signed in', () => {
      const r = authorize('member:read', { tenantId: 'tenant-a' });
      expect(r.allowed).toBe(false);
    });
    it('denies unpermitted action', async () => {
      await signIn('coach', 'coach123');
      const r = authorize('risk:override', { tenantId: 'tenant-a' });
      expect(r.allowed).toBe(false);
    });
  });

  describe('scope enforcement by role', () => {
    it('Front Desk restricted to own location', async () => {
      await signIn('frontdesk', 'desk123');
      expect(checkScope({ tenantId: 'tenant-a', locationId: 'loc-main' })).toBe(true);
      expect(checkScope({ tenantId: 'tenant-a', locationId: 'other-loc' })).toBe(false);
    });
    it('Coach restricted to own location+team', async () => {
      await signIn('coach', 'coach123');
      expect(checkScope({ tenantId: 'tenant-a', locationId: 'loc-main', teamId: 'team-swim' })).toBe(true);
      expect(checkScope({ tenantId: 'tenant-a', locationId: 'loc-main', teamId: 'other-team' })).toBe(false);
    });
    it('Auditor has tenant-wide scope', async () => {
      await signIn('auditor', 'audit123');
      expect(checkScope({ tenantId: 'tenant-a', locationId: 'any', teamId: 'any' })).toBe(true);
    });
  });

  describe('currentPermissions', () => {
    it('returns permissions for signed-in user', async () => {
      await signIn('admin', 'admin123');
      const perms = currentPermissions();
      expect(perms).toContain('member:read');
      expect(perms).toContain('compliance:manage');
    });
    it('returns empty when not signed in', () => {
      expect(currentPermissions()).toEqual([]);
    });
  });

  describe('authorize without entity', () => {
    it('skips scope check when entity is null', async () => {
      await signIn('admin', 'admin123');
      const r = authorize('member:read', null);
      expect(r.allowed).toBe(true);
    });
  });

  describe('checkScope not signed in', () => {
    it('returns false', () => {
      expect(checkScope({ tenantId: 'tenant-a' })).toBe(false);
    });
  });

  describe('signing keys', () => {
    it('returns key for valid tenant when admin signed in', async () => {
      await signIn('admin', 'admin123');
      const r = getSigningKey('tenant-a');
      expect(r.key).toBeTruthy();
      expect(r.error).toBeNull();
    });
    it('returns error when not signed in', () => {
      const r = getSigningKey('tenant-a');
      expect(r.key).toBeNull();
      expect(r.error).toBeTruthy();
    });
    it('returns error for non-admin role', async () => {
      await signIn('coach', 'coach123');
      const r = getSigningKey('tenant-a');
      expect(r.key).toBeNull();
    });
    it('returns error for invalid tenant ID format', async () => {
      await signIn('admin', 'admin123');
      const r = getSigningKey('INVALID');
      expect(r.key).toBeNull();
    });
    it('lists key IDs for admin — scoped to own tenant', async () => {
      await signIn('admin', 'admin123');
      const ids = listKeyIds();
      expect(ids.length).toBe(1);
      expect(ids).toContain('tenant-a');
    });
    it('lists empty when not signed in', () => {
      expect(listKeyIds()).toEqual([]);
    });
  });

  describe('signing key cross-tenant access', () => {
    it('admin is denied signing key for a different tenant', async () => {
      await signIn('admin', 'admin123');
      const r = getSigningKey('tenant-b');
      expect(r.key).toBeNull();
      expect(r.error).toContain('Cross-tenant');
    });

    it('admin can retrieve own tenant signing key', async () => {
      await signIn('admin', 'admin123');
      const r = getSigningKey('tenant-a');
      expect(r.key).toBeTruthy();
      expect(r.error).toBeNull();
    });
  });

  describe('audit logging on auth events', () => {
    it('sign-in creates audit entry', async () => {
      await signIn('admin', 'admin123');
      const entries = await readAuditLog();
      expect(entries.find((e) => e.action === 'auth:sign-in')).toBeTruthy();
    });
    it('sign-out creates audit entry', async () => {
      await signIn('admin', 'admin123');
      await signOut();
      const entries = await readAuditLog();
      expect(entries.find((e) => e.action === 'auth:sign-out')).toBeTruthy();
    });
  });
});
