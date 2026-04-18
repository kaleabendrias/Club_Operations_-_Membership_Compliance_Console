import { describe, it, expect } from 'vitest';
import {
  loadSeedTenants, loadSeedUsers, loadSeedMembers, loadSeedCoupons,
  loadSeedEvents, loadSeedCheckins, loadSeedCertifications,
  loadSeedFieldTemplates, loadSeedConfig, loadSeedBusinessConfig,
  loadSigningKey, allSigningKeyIds, loadChannelKey,
} from '../../src/layers/persistence-adapters/seed-loader.js';

describe('seed-loader', () => {
  describe('loadSeedTenants', () => {
    it('returns a non-empty array', () => {
      const tenants = loadSeedTenants();
      expect(Array.isArray(tenants)).toBe(true);
      expect(tenants.length).toBeGreaterThan(0);
    });

    it('returns a deep clone each time', () => {
      const a = loadSeedTenants();
      const b = loadSeedTenants();
      expect(a).not.toBe(b);
      a[0].name = 'mutated';
      expect(b[0].name).not.toBe('mutated');
    });
  });

  describe('loadSeedUsers', () => {
    it('returns a non-empty array', () => {
      const users = loadSeedUsers();
      expect(Array.isArray(users)).toBe(true);
      expect(users.length).toBeGreaterThan(0);
    });

    it('each user has id and username fields', () => {
      const users = loadSeedUsers();
      users.forEach((u) => {
        expect(u.id).toBeTruthy();
        expect(u.username).toBeTruthy();
      });
    });
  });

  describe('loadSeedMembers', () => {
    it('returns a non-empty array', () => {
      const members = loadSeedMembers();
      expect(Array.isArray(members)).toBe(true);
      expect(members.length).toBeGreaterThan(0);
    });

    it('each member has id and tenantId', () => {
      const members = loadSeedMembers();
      members.forEach((m) => {
        expect(m.id).toBeTruthy();
        expect(m.tenantId).toBeTruthy();
      });
    });
  });

  describe('loadSeedCoupons', () => {
    it('returns an array', () => {
      expect(Array.isArray(loadSeedCoupons())).toBe(true);
    });
  });

  describe('loadSeedEvents', () => {
    it('returns a non-empty array', () => {
      const events = loadSeedEvents();
      expect(Array.isArray(events)).toBe(true);
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('loadSeedCheckins', () => {
    it('returns a non-empty array', () => {
      const checkins = loadSeedCheckins();
      expect(Array.isArray(checkins)).toBe(true);
      expect(checkins.length).toBeGreaterThan(0);
    });
  });

  describe('loadSeedCertifications', () => {
    it('returns an array', () => {
      expect(Array.isArray(loadSeedCertifications())).toBe(true);
    });
  });

  describe('loadSeedFieldTemplates', () => {
    it('returns an object with template keys', () => {
      const templates = loadSeedFieldTemplates();
      expect(typeof templates).toBe('object');
      expect(templates).not.toBeNull();
    });
  });

  describe('loadSeedConfig', () => {
    it('returns a config object with version', () => {
      const config = loadSeedConfig();
      expect(config).toBeTruthy();
      expect(typeof config).toBe('object');
    });

    it('returns a clone', () => {
      const a = loadSeedConfig();
      const b = loadSeedConfig();
      expect(a).not.toBe(b);
    });
  });

  describe('loadSeedBusinessConfig', () => {
    it('returns an object', () => {
      const bc = loadSeedBusinessConfig();
      expect(bc).toBeTruthy();
      expect(typeof bc).toBe('object');
    });
  });

  describe('loadSigningKey', () => {
    it('returns key string for known tenant', () => {
      const key = loadSigningKey('tenant-a');
      expect(typeof key).toBe('string');
      expect(key.length).toBeGreaterThan(0);
    });

    it('returns key for tenant-b', () => {
      expect(typeof loadSigningKey('tenant-b')).toBe('string');
    });

    it('returns key for tenant-c', () => {
      expect(typeof loadSigningKey('tenant-c')).toBe('string');
    });

    it('returns null for unknown tenant', () => {
      expect(loadSigningKey('tenant-zzz')).toBeNull();
    });
  });

  describe('allSigningKeyIds', () => {
    it('returns array of known tenant ids', () => {
      const ids = allSigningKeyIds();
      expect(Array.isArray(ids)).toBe(true);
      expect(ids).toContain('tenant-a');
      expect(ids).toContain('tenant-b');
      expect(ids).toContain('tenant-c');
    });
  });

  describe('loadChannelKey', () => {
    it('returns key for app-config channel', () => {
      const key = loadChannelKey('app-config');
      expect(typeof key).toBe('string');
      expect(key.length).toBeGreaterThan(0);
    });

    it('returns key for business-config channel', () => {
      expect(typeof loadChannelKey('business-config')).toBe('string');
    });

    it('returns null for unknown channel', () => {
      expect(loadChannelKey('unknown-channel')).toBeNull();
    });
  });
});
