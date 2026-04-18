import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getAllTenants, getActiveTenants, searchTenants,
  getTenantById, setTenantActive, resetToSeed,
} from '../src/layers/application-services/tenant-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('tenant-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('unauthenticated read denial', () => {
    it('getAllTenants returns empty when not signed in', async () => {
      expect(await getAllTenants()).toEqual([]);
    });

    it('getActiveTenants returns empty when not signed in', async () => {
      expect(await getActiveTenants()).toEqual([]);
    });

    it('searchTenants returns empty when not signed in', async () => {
      expect(await searchTenants('acme')).toEqual([]);
    });

    it('getTenantById returns null when not signed in', async () => {
      expect(await getTenantById('tenant-a')).toBeNull();
    });
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('loads seed tenants', async () => {
      const all = await getAllTenants();
      expect(all.length).toBe(3);
    });

    it('filters active tenants', async () => {
      const active = await getActiveTenants();
      expect(active.length).toBe(2);
    });

    it('searches by name', async () => {
      expect((await searchTenants('acme')).length).toBe(1);
    });

    it('searches by plan', async () => {
      expect((await searchTenants('enterprise')).length).toBe(1);
    });

    it('empty search returns all', async () => {
      expect((await searchTenants('')).length).toBe(3);
    });

    it('gets tenant by id', async () => {
      const t = await getTenantById('tenant-a');
      expect(t.name).toBe('Acme Corporation');
    });

    it('returns null for missing id', async () => {
      expect(await getTenantById('nonexistent')).toBeNull();
    });
  });

  describe('setTenantActive', () => {
    it('admin can toggle active status', async () => {
      await signIn('admin', 'admin123');
      const r = await setTenantActive('tenant-a', false);
      expect(r.ok).toBe(true);
      expect((await getTenantById('tenant-a')).active).toBe(false);
    });

    it('requires sign-in', async () => {
      const r = await setTenantActive('tenant-a', false);
      expect(r.ok).toBe(false);
    });

    it('non-admin cannot toggle', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await setTenantActive('tenant-a', false);
      expect(r.ok).toBe(false);
    });

    it('returns error for missing tenant', async () => {
      await signIn('admin', 'admin123');
      const r = await setTenantActive('nonexistent', true);
      expect(r.ok).toBe(false);
    });
  });

  it('resets to seed', async () => {
    await signIn('admin', 'admin123');
    await setTenantActive('tenant-a', false);
    await resetToSeed();
    expect((await getTenantById('tenant-a')).active).toBe(true);
  });
});
