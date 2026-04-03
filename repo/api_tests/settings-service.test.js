import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import { listStorageKeys, clearAllStorage } from '../src/layers/application-services/settings-service.js';
import * as idb from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('settings-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('lists storage keys', async () => {
      await idb.saveEntity('test-key', 'val');
      expect(await listStorageKeys()).toContain('test-key');
    });

    it('clearAllStorage requires explicit confirmation', async () => {
      await idb.saveEntity('a', 1);
      const r = await clearAllStorage();
      expect(r.ok).toBe(false);
      expect(r.error).toContain('confirmation');
    });

    it('clearAllStorage with confirmation succeeds', async () => {
      await idb.saveEntity('a', 1);
      await idb.saveEntity('b', 2);
      const r = await clearAllStorage(true);
      expect(r.ok).toBe(true);
    });
  });

  describe('unauthorized access', () => {
    it('listStorageKeys returns empty when not signed in', async () => {
      await idb.saveEntity('test-key', 'val');
      expect(await listStorageKeys()).toEqual([]);
    });

    it('clearAllStorage fails when not signed in', async () => {
      const r = await clearAllStorage(true);
      expect(r.ok).toBe(false);
    });

    it('non-admin cannot list keys', async () => {
      await signIn('frontdesk', 'desk123');
      expect(await listStorageKeys()).toEqual([]);
    });

    it('non-admin cannot clear storage', async () => {
      await signIn('coach', 'coach123');
      const r = await clearAllStorage(true);
      expect(r.ok).toBe(false);
    });

    it('Auditor cannot clear storage', async () => {
      await signIn('auditor', 'audit123');
      const r = await clearAllStorage(true);
      expect(r.ok).toBe(false);
    });
  });
});
