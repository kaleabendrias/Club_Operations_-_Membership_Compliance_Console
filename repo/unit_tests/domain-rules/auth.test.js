import { describe, it, expect } from 'vitest';
import {
  authenticateUser, hasPermission, allPermissionsForRole,
  isInScope, createSession, ROLES,
} from '../../src/layers/domain-rules/auth.js';

describe('auth domain rules', () => {
  const user = {
    id: 'u1', username: 'admin', name: 'Admin',
    role: 'Administrator', tenantId: 'tenant-a', locationId: 'loc-1', teamId: null,
    passwordHash: 'abc123def456', passwordSalt: 'salt1',
  };

  describe('authenticateUser', () => {
    it('returns ok for matching hash', () => {
      expect(authenticateUser(user, 'abc123def456')).toEqual({ ok: true, error: null });
    });
    it('returns error for non-matching hash', () => {
      const r = authenticateUser(user, 'wrong_hash_val');
      expect(r.ok).toBe(false);
    });
    it('returns error for null user', () => {
      const r = authenticateUser(null, 'any');
      expect(r.ok).toBe(false);
      expect(r.error).toBe('User not found');
    });
    it('returns error for undefined user', () => {
      expect(authenticateUser(undefined, 'x').ok).toBe(false);
    });
    it('returns error for user without passwordHash', () => {
      expect(authenticateUser({ id: 'u', username: 'u' }, 'hash').ok).toBe(false);
    });
    it('returns error for empty computedHash', () => {
      expect(authenticateUser(user, '').ok).toBe(false);
    });
    it('constant-time rejects different-length hashes', () => {
      const r = authenticateUser(user, 'short');
      expect(r.ok).toBe(false);
    });
  });

  describe('hasPermission', () => {
    it('Administrator has all permissions', () => {
      expect(hasPermission(ROLES.ADMINISTRATOR, 'member:read')).toBe(true);
      expect(hasPermission(ROLES.ADMINISTRATOR, 'risk:override')).toBe(true);
      expect(hasPermission(ROLES.ADMINISTRATOR, 'compliance:manage')).toBe(true);
    });
    it('Coach cannot write members', () => {
      expect(hasPermission(ROLES.COACH, 'member:write')).toBe(false);
    });
    it('Front Desk can read/write members', () => {
      expect(hasPermission(ROLES.FRONT_DESK, 'member:read')).toBe(true);
      expect(hasPermission(ROLES.FRONT_DESK, 'member:write')).toBe(true);
    });
    it('Auditor can view audits but not manage settings', () => {
      expect(hasPermission(ROLES.AUDITOR, 'audit:view')).toBe(true);
      expect(hasPermission(ROLES.AUDITOR, 'settings:manage')).toBe(false);
    });
    it('returns false for unknown action', () => {
      expect(hasPermission(ROLES.ADMINISTRATOR, 'nonexistent:action')).toBe(false);
    });
    it('Coach has ops:read but not ops:checkin or compliance:manage', () => {
      expect(hasPermission(ROLES.COACH, 'ops:read')).toBe(true);
      expect(hasPermission(ROLES.COACH, 'ops:checkin')).toBe(false);
      expect(hasPermission(ROLES.COACH, 'ops:cert-approve')).toBe(false);
      expect(hasPermission(ROLES.COACH, 'compliance:manage')).toBe(false);
    });
    it('Auditor has analytics:read', () => {
      expect(hasPermission(ROLES.AUDITOR, 'analytics:read')).toBe(true);
    });
  });

  describe('allPermissionsForRole', () => {
    it('returns array for Administrator', () => {
      const perms = allPermissionsForRole(ROLES.ADMINISTRATOR);
      expect(perms).toContain('member:read');
      expect(perms).toContain('risk:override');
      expect(perms.length).toBeGreaterThan(10);
    });
    it('Auditor has fewer permissions than Admin', () => {
      const auditor = allPermissionsForRole(ROLES.AUDITOR);
      const admin = allPermissionsForRole(ROLES.ADMINISTRATOR);
      expect(auditor.length).toBeLessThan(admin.length);
    });
  });

  describe('isInScope', () => {
    it('Admin covers all entities in same tenant', () => {
      expect(isInScope(
        { role: ROLES.ADMINISTRATOR, tenantId: 'a' },
        { tenantId: 'a', locationId: 'x', teamId: 'y' }
      )).toBe(true);
    });
    it('rejects cross-tenant access', () => {
      expect(isInScope(
        { role: ROLES.ADMINISTRATOR, tenantId: 'a' },
        { tenantId: 'b' }
      )).toBe(false);
    });
    it('Front Desk limited to own location', () => {
      const desk = { role: ROLES.FRONT_DESK, tenantId: 'a', locationId: 'loc-1' };
      expect(isInScope(desk, { tenantId: 'a', locationId: 'loc-1' })).toBe(true);
      expect(isInScope(desk, { tenantId: 'a', locationId: 'loc-2' })).toBe(false);
      expect(isInScope(desk, { tenantId: 'a' })).toBe(true); // no location on entity
    });
    it('Coach limited to own location+team', () => {
      const coach = { role: ROLES.COACH, tenantId: 'a', locationId: 'loc-1', teamId: 'swim' };
      expect(isInScope(coach, { tenantId: 'a', locationId: 'loc-1', teamId: 'swim' })).toBe(true);
      expect(isInScope(coach, { tenantId: 'a', locationId: 'loc-1', teamId: 'gym' })).toBe(false);
      expect(isInScope(coach, { tenantId: 'a', locationId: 'loc-2', teamId: 'swim' })).toBe(false);
    });
    it('Auditor covers whole tenant', () => {
      expect(isInScope(
        { role: ROLES.AUDITOR, tenantId: 'a' },
        { tenantId: 'a', locationId: 'x', teamId: 'y' }
      )).toBe(true);
    });
    it('returns false for null user or entity', () => {
      expect(isInScope(null, { tenantId: 'a' })).toBe(false);
      expect(isInScope({ role: ROLES.ADMINISTRATOR, tenantId: 'a' }, null)).toBe(false);
    });
    it('returns false for unknown role', () => {
      expect(isInScope({ role: 'Unknown', tenantId: 'a' }, { tenantId: 'a' })).toBe(false);
    });
  });

  describe('createSession', () => {
    it('creates frozen session from user', () => {
      const s = createSession(user);
      expect(s.userId).toBe('u1');
      expect(s.role).toBe('Administrator');
      expect(s.tenantId).toBe('tenant-a');
      expect(Object.isFrozen(s)).toBe(true);
    });
  });

  describe('ROLES constant', () => {
    it('is frozen', () => {
      expect(Object.isFrozen(ROLES)).toBe(true);
    });
    it('has 4 roles', () => {
      expect(Object.keys(ROLES).length).toBe(4);
    });
  });
});
