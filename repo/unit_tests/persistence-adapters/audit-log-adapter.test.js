import { describe, it, expect, beforeEach } from 'vitest';
import { appendEntry, readAll, readByTenant, readByUser, count, countByTenant, exportAsJson } from '../../src/layers/persistence-adapters/audit-log-adapter.js';
import { clearAuditLog } from '../../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('audit-log-adapter', () => {
  beforeEach(async () => {
    await clearAuditLog();
  });

  it('starts empty', async () => {
    expect(await count()).toBe(0);
    expect(await readAll()).toEqual([]);
  });

  it('appends entries immutably', async () => {
    await appendEntry({ id: '1', tenantId: 'a', userId: 'u1', action: 'test', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', tenantId: 'a', userId: 'u2', action: 'test2', timestamp: '2026-01-02T00:00:00.000Z' });
    expect(await count()).toBe(2);
  });

  it('readAll returns newest first by default', async () => {
    await appendEntry({ id: '1', tenantId: 'a', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', tenantId: 'a', timestamp: '2026-01-02T00:00:00.000Z' });
    const all = await readAll();
    expect(all[0].id).toBe('2');
  });

  it('readAll can return oldest first', async () => {
    await appendEntry({ id: '1', tenantId: 'a', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', tenantId: 'a', timestamp: '2026-01-02T00:00:00.000Z' });
    const all = await readAll(false);
    expect(all[0].id).toBe('1');
  });

  it('filters by tenant', async () => {
    await appendEntry({ id: '1', tenantId: 'a', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', tenantId: 'b', timestamp: '2026-01-01T00:00:00.000Z' });
    expect((await readByTenant('a')).length).toBe(1);
  });

  it('filters by user', async () => {
    await appendEntry({ id: '1', userId: 'u1', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', userId: 'u2', timestamp: '2026-01-01T00:00:00.000Z' });
    expect((await readByUser('u1')).length).toBe(1);
  });

  it('countByTenant returns tenant-scoped count', async () => {
    await appendEntry({ id: '1', tenantId: 'a', timestamp: '2026-01-01T00:00:00.000Z' });
    await appendEntry({ id: '2', tenantId: 'b', timestamp: '2026-01-02T00:00:00.000Z' });
    expect(await countByTenant('a')).toBe(1);
    expect(await countByTenant('b')).toBe(1);
  });

  it('exports as JSON string', async () => {
    await appendEntry({ id: '1', tenantId: 'a', timestamp: '2026-01-01T00:00:00.000Z' });
    const json = await exportAsJson();
    expect(JSON.parse(json).length).toBe(1);
  });
});
