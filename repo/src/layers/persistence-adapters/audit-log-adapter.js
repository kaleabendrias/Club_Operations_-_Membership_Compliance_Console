/**
 * Persistence adapter: Immutable audit log backed by IndexedDB.
 * Entries are append-only — no update, no delete.
 * Uses the audit_log store with tenant-keyed and user-keyed indexes.
 */

import {
  saveAuditEntry, getAuditEntries, getAuditEntriesByTenant,
  getAuditEntriesByUser, countAuditEntries, countAuditEntriesByTenant,
} from './indexeddb-adapter.js';

/** Append a new entry. Entries are immutable once written. */
export async function appendEntry(entry) {
  await saveAuditEntry(entry);
}

/** Read all log entries (newest first by default). */
export async function readAll(newestFirst = true) {
  return getAuditEntries(newestFirst);
}

/** Read entries filtered by tenantId. */
export async function readByTenant(tenantId) {
  return getAuditEntriesByTenant(tenantId);
}

/** Read entries filtered by userId. */
export async function readByUser(userId) {
  return getAuditEntriesByUser(userId);
}

/** Count total entries. */
export async function count() {
  return countAuditEntries();
}

/** Count entries for a specific tenant. */
export async function countByTenant(tenantId) {
  return countAuditEntriesByTenant(tenantId);
}

/**
 * Export log as JSON string (for backup).
 * This is read-only extraction — does not modify the log.
 */
export async function exportAsJson() {
  const entries = await readAll(false);
  return JSON.stringify(entries, null, 2);
}
