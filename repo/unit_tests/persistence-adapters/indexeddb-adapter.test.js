import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveDocMeta, getDocMetaByTenant, getDocMeta, deleteDoc,
  saveChunk, readAllChunks, saveShareLink, getShareLink,
  saveEntity, loadEntity, removeEntity, entityKeys, clearAll,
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
});
