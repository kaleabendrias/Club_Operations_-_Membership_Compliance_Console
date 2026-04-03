import { describe, it, expect, beforeEach } from 'vitest';
import { appendEntry, readAll, readByTenant, readByUser, count, exportAsJson } from '../../src/layers/persistence-adapters/audit-log-adapter.js';

describe('audit-log-adapter', () => {
  beforeEach(() => localStorage.clear());

  it('starts empty', () => {
    expect(count()).toBe(0);
    expect(readAll()).toEqual([]);
  });

  it('appends entries immutably', () => {
    appendEntry({ id: '1', tenantId: 'a', userId: 'u1', action: 'test' });
    appendEntry({ id: '2', tenantId: 'a', userId: 'u2', action: 'test2' });
    expect(count()).toBe(2);
  });

  it('readAll returns newest first by default', () => {
    appendEntry({ id: '1', tenantId: 'a' });
    appendEntry({ id: '2', tenantId: 'a' });
    const all = readAll();
    expect(all[0].id).toBe('2');
  });

  it('readAll can return oldest first', () => {
    appendEntry({ id: '1', tenantId: 'a' });
    appendEntry({ id: '2', tenantId: 'a' });
    const all = readAll(false);
    expect(all[0].id).toBe('1');
  });

  it('filters by tenant', () => {
    appendEntry({ id: '1', tenantId: 'a' });
    appendEntry({ id: '2', tenantId: 'b' });
    expect(readByTenant('a').length).toBe(1);
  });

  it('filters by user', () => {
    appendEntry({ id: '1', userId: 'u1' });
    appendEntry({ id: '2', userId: 'u2' });
    expect(readByUser('u1').length).toBe(1);
  });

  it('exports as JSON string', () => {
    appendEntry({ id: '1', tenantId: 'a' });
    const json = exportAsJson();
    expect(JSON.parse(json).length).toBe(1);
  });
});
