import { describe, it, expect } from 'vitest';
import { createTenant, isTenantActive, tenantUserCount, tenantMatchesFilter } from '../../src/layers/domain-rules/tenant.js';

const raw = {
  id: 't1', name: 'Acme', plan: 'enterprise', active: true,
  users: [{ id: 'u1' }], settings: { theme: 'light' },
};

describe('tenant domain rules', () => {
  describe('createTenant', () => {
    it('creates frozen tenant', () => {
      const t = createTenant(raw);
      expect(Object.isFrozen(t)).toBe(true);
      expect(t.id).toBe('t1');
    });
    it('freezes users array', () => {
      expect(Object.isFrozen(createTenant(raw).users)).toBe(true);
    });
    it('freezes settings', () => {
      expect(Object.isFrozen(createTenant(raw).settings)).toBe(true);
    });
  });

  describe('isTenantActive', () => {
    it('true when active', () => expect(isTenantActive(createTenant(raw))).toBe(true));
    it('false when inactive', () => expect(isTenantActive(createTenant({ ...raw, active: false }))).toBe(false));
  });

  describe('tenantUserCount', () => {
    it('returns user count', () => expect(tenantUserCount(createTenant(raw))).toBe(1));
  });

  describe('tenantMatchesFilter', () => {
    const t = createTenant(raw);
    it('matches by name', () => expect(tenantMatchesFilter(t, 'acme')).toBe(true));
    it('matches by id', () => expect(tenantMatchesFilter(t, 't1')).toBe(true));
    it('matches by plan', () => expect(tenantMatchesFilter(t, 'enterprise')).toBe(true));
    it('no match', () => expect(tenantMatchesFilter(t, 'zzz')).toBe(false));
  });
});
