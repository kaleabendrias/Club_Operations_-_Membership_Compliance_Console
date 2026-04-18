import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveDocMeta, getDocMetaByTenant, getDocMeta, deleteDoc,
  saveChunk, readAllChunks, saveShareLink, getShareLink,
  saveEntity, loadEntity, removeEntity, entityKeys, clearAll,
  saveAuditEntry, getAuditEntries, getAuditEntriesByTenant,
  getAuditEntriesByUser, countAuditEntries, countAuditEntriesByTenant,
  clearAuditLog,
} from '../../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('indexeddb-adapter', () => {
  beforeEach(async () => {
    await clearAll();
  });

  describe('document metadata', () => {
    const meta = { id: 'd1', tenantId: 't1', fileName: 'test.pdf', memberId: null };

    it('saves and retrieves metadata', async () => {
      await saveDocMeta(meta);
      const result = await getDocMeta('d1');
      expect(result.fileName).toBe('test.pdf');
    });

    it('queries by tenant', async () => {
      await saveDocMeta(meta);
      await saveDocMeta({ ...meta, id: 'd2', tenantId: 't2' });
      const t1Docs = await getDocMetaByTenant('t1');
      expect(t1Docs.length).toBe(1);
    });

    it('returns null for missing doc', async () => {
      const result = await getDocMeta('nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('chunks', () => {
    it('saves and reads chunks as Blob', async () => {
      const data1 = new ArrayBuffer(10);
      const data2 = new ArrayBuffer(20);
      await saveChunk('d1', 0, data1);
      await saveChunk('d1', 1, data2);
      const blob = await readAllChunks('d1');
      expect(blob.size).toBe(30);
    });

    it('returns empty Blob for no chunks', async () => {
      const blob = await readAllChunks('nonexistent');
      expect(blob.size).toBe(0);
    });
  });

  describe('deleteDoc', () => {
    it('removes meta and chunks', async () => {
      await saveDocMeta({ id: 'd1', tenantId: 't1', fileName: 'x' });
      await saveChunk('d1', 0, new ArrayBuffer(5));
      await deleteDoc('d1');
      expect(await getDocMeta('d1')).toBeNull();
      const blob = await readAllChunks('d1');
      expect(blob.size).toBe(0);
    });
  });

  describe('share links', () => {
    it('saves and retrieves share link', async () => {
      const link = { token: 'tok1', docId: 'd1', active: true };
      await saveShareLink(link);
      const result = await getShareLink('tok1');
      expect(result.docId).toBe('d1');
    });

    it('returns null for missing token', async () => {
      expect(await getShareLink('missing')).toBeNull();
    });
  });

  describe('entity store', () => {
    it('saves and loads entity', async () => {
      await saveEntity('members', [{ id: 'm1', name: 'Test' }]);
      const result = await loadEntity('members');
      expect(result).toEqual([{ id: 'm1', name: 'Test' }]);
    });

    it('returns null for missing entity', async () => {
      expect(await loadEntity('nonexistent')).toBeNull();
    });

    it('removes entity', async () => {
      await saveEntity('key1', 'value1');
      await removeEntity('key1');
      expect(await loadEntity('key1')).toBeNull();
    });

    it('lists all entity keys', async () => {
      await saveEntity('members', []);
      await saveEntity('coupons', []);
      await saveEntity('events', []);
      const keys = await entityKeys();
      expect(keys).toContain('members');
      expect(keys).toContain('coupons');
      expect(keys).toContain('events');
      expect(keys.length).toBe(3);
    });

    it('overwrites existing entity', async () => {
      await saveEntity('k', { a: 1 });
      await saveEntity('k', { a: 2 });
      expect(await loadEntity('k')).toEqual({ a: 2 });
    });

    it('clearAll removes entities too', async () => {
      await saveEntity('x', 123);
      await clearAll();
      expect(await loadEntity('x')).toBeNull();
    });
  });

  describe('audit log store', () => {
    const e1 = { id: 'aud-1', tenantId: 'tenant-a', userId: 'u1', action: 'test', timestamp: '2026-01-01T00:00:00.000Z' };
    const e2 = { id: 'aud-2', tenantId: 'tenant-b', userId: 'u2', action: 'test', timestamp: '2026-01-02T00:00:00.000Z' };

    // clearAll() intentionally preserves audit entries; clear explicitly here.
    beforeEach(async () => { await clearAuditLog(); });

    it('saves and retrieves audit entries', async () => {
      await saveAuditEntry(e1);
      const all = await getAuditEntries();
      expect(all.find((e) => e.id === 'aud-1')).toBeTruthy();
    });

    it('returns newest first by default', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      const entries = await getAuditEntries();
      expect(entries[0].id).toBe('aud-2');
    });

    it('returns oldest first when newestFirst=false', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      const entries = await getAuditEntries(false);
      expect(entries[0].id).toBe('aud-1');
    });

    it('filters by tenantId', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      const tenantA = await getAuditEntriesByTenant('tenant-a');
      expect(tenantA.length).toBe(1);
      expect(tenantA[0].id).toBe('aud-1');
    });

    it('filters by userId', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      const u1 = await getAuditEntriesByUser('u1');
      expect(u1.length).toBe(1);
      expect(u1[0].id).toBe('aud-1');
    });

    it('counts all entries', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      expect(await countAuditEntries()).toBe(2);
    });

    it('counts entries by tenant', async () => {
      await saveAuditEntry(e1);
      await saveAuditEntry(e2);
      expect(await countAuditEntriesByTenant('tenant-a')).toBe(1);
      expect(await countAuditEntriesByTenant('tenant-b')).toBe(1);
    });

    it('clearAuditLog removes all entries', async () => {
      await saveAuditEntry(e1);
      await clearAuditLog();
      expect(await countAuditEntries()).toBe(0);
    });

    it('clearAll preserves audit entries (audit log is immutable)', async () => {
      await saveAuditEntry(e1);
      await clearAll();
      expect(await countAuditEntries()).toBe(1);
    });

    it('returns empty array when no entries', async () => {
      expect(await getAuditEntries()).toEqual([]);
      expect(await getAuditEntriesByTenant('x')).toEqual([]);
      expect(await getAuditEntriesByUser('x')).toEqual([]);
    });

    it('getAuditEntriesByTenant sorts multiple same-tenant entries', async () => {
      const ea = { id: 'a1', tenantId: 'tx', userId: 'u1', action: 'x', timestamp: '2026-01-01T00:00:00.000Z' };
      const eb = { id: 'a2', tenantId: 'tx', userId: 'u1', action: 'x', timestamp: '2026-01-02T00:00:00.000Z' };
      await saveAuditEntry(ea);
      await saveAuditEntry(eb);
      const entries = await getAuditEntriesByTenant('tx');
      expect(entries.length).toBe(2);
      expect(entries[0].id).toBe('a2');
    });

    it('getAuditEntriesByUser returns entries for user', async () => {
      await saveAuditEntry({ id: 'u1a', tenantId: 'ta', userId: 'usr1', action: 'x', timestamp: '2026-01-01T00:00:00.000Z' });
      const entries = await getAuditEntriesByUser('usr1');
      expect(entries.length).toBe(1);
      expect(entries[0].id).toBe('u1a');
    });
  });
});
