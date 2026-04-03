import { describe, it, expect, beforeEach, vi } from 'vitest';
import { save, load, remove, keys, clear } from '../../src/layers/persistence-adapters/local-storage-adapter.js';

describe('local-storage-adapter', () => {
  beforeEach(() => localStorage.clear());

  describe('save/load', () => {
    it('round-trips a string', () => {
      save('k1', 'hello');
      expect(load('k1')).toBe('hello');
    });
    it('round-trips an object', () => {
      save('k2', { a: 1 });
      expect(load('k2')).toEqual({ a: 1 });
    });
    it('round-trips an array', () => {
      save('k3', [1, 2, 3]);
      expect(load('k3')).toEqual([1, 2, 3]);
    });
    it('returns null for missing key', () => {
      expect(load('missing')).toBeNull();
    });
    it('returns true on successful save', () => {
      expect(save('x', 1)).toBe(true);
    });
  });

  describe('remove', () => {
    it('removes a stored key', () => {
      save('r1', 'val');
      remove('r1');
      expect(load('r1')).toBeNull();
    });
  });

  describe('keys', () => {
    it('returns empty array when nothing stored', () => {
      expect(keys()).toEqual([]);
    });
    it('lists only prefixed keys', () => {
      save('a', 1);
      save('b', 2);
      localStorage.setItem('foreign', 'x');
      const k = keys();
      expect(k).toContain('a');
      expect(k).toContain('b');
      expect(k).not.toContain('foreign');
    });
  });

  describe('save error handling', () => {
    it('returns false when localStorage.setItem throws', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
      expect(save('fail', 'data')).toBe(false);
      vi.restoreAllMocks();
    });
  });

  describe('load error handling', () => {
    it('returns null when localStorage has invalid JSON', () => {
      localStorage.setItem('lspa_bad', '{invalid json');
      expect(load('bad')).toBeNull();
    });
  });

  describe('clear', () => {
    it('removes only prefixed keys', () => {
      save('c1', 1);
      localStorage.setItem('foreign', 'x');
      clear();
      expect(load('c1')).toBeNull();
      expect(localStorage.getItem('foreign')).toBe('x');
    });
  });
});
