/**
 * Application service: Tenant operations.
 * Data stored in IndexedDB entity_store.
 */

import { createTenant, isTenantActive, tenantMatchesFilter } from '../domain-rules/tenant.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { loadSeedTenants } from '../persistence-adapters/seed-loader.js';
import { authorize, getSession } from './auth-service.js';

const ENTITY_KEY = 'tenants';

async function ensureSeeded() {
  if ((await idb.loadEntity(ENTITY_KEY)) === null) {
    await idb.saveEntity(ENTITY_KEY, loadSeedTenants());
  }
}

export async function getAllTenants() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('settings:manage', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, 'Denied settings:manage (getAllTenants)'));
    return [];
  }
  await ensureSeeded();
  const raw = (await idb.loadEntity(ENTITY_KEY)) ?? [];
  return raw.map(createTenant);
}

export async function getActiveTenants() {
  return (await getAllTenants()).filter(isTenantActive);
}

export async function searchTenants(query) {
  const all = await getAllTenants();
  if (!query) return all;
  return all.filter((t) => tenantMatchesFilter(t, query));
}

export async function getTenantById(id) {
  return (await getAllTenants()).find((t) => t.id === id) ?? null;
}

export async function setTenantActive(id, active) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = authorize('settings:manage', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied settings:manage (setTenantActive ${id})`,
    ));
    return { ok: false, error: auth.reason };
  }

  await ensureSeeded();
  const tenants = (await idb.loadEntity(ENTITY_KEY)) ?? [];
  const idx = tenants.findIndex((t) => t.id === id);
  if (idx === -1) return { ok: false, error: 'Tenant not found' };
  tenants[idx].active = active;
  await idb.saveEntity(ENTITY_KEY, tenants);

  await auditLog.appendEntry(createAuditEntry(
    'tenant:set-active', session.userId, session.tenantId,
    `Set tenant ${id} active=${active}`,
  ));

  return { ok: true, error: null };
}

export async function resetToSeed() {
  const seed = loadSeedTenants();
  await idb.saveEntity(ENTITY_KEY, seed);
  return seed.map(createTenant);
}
