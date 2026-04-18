/**
 * Application service: Settings & storage management.
 * Exposes IDB entity-store introspection to the UI layer.
 */

import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import { createAuditEntry } from '../domain-rules/compliance.js';
import { authorize, getSession } from './auth-service.js';

/** List all entity-store keys (requires settings:manage). */
export async function listStorageKeys() {
  const session = getSession();
  const auth = authorize('settings:manage', { tenantId: session?.tenantId });
  if (!auth.allowed) {
    if (session) await auditLog.appendEntry(createAuditEntry('auth:denied', session.userId, session.tenantId, 'Denied settings:manage (listStorageKeys)'));
    return [];
  }
  return idb.entityKeys();
}

/**
 * Clear all entity-store data (destructive — admin only).
 * Requires explicit confirmation flag to prevent accidental invocation.
 */
export async function clearAllStorage(confirmed = false) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = authorize('settings:manage', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      'Denied settings:manage (clearAllStorage)',
    ));
    return { ok: false, error: auth.reason };
  }

  if (!confirmed) {
    return { ok: false, error: 'Destructive action requires explicit confirmation' };
  }

  await auditLog.appendEntry(createAuditEntry(
    'settings:clear-storage', session.userId, session.tenantId,
    'Cleared all entity storage',
  ));

  await idb.clearAll();
  return { ok: true, error: null };
}
