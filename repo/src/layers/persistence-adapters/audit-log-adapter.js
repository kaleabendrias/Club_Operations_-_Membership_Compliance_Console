/**
 * Persistence adapter: Immutable local audit log.
 * Entries are append-only — no update, no delete.
 * Uses localStorage with a dedicated key prefix.
 */

import * as storage from './local-storage-adapter.js';

const LOG_KEY = 'audit_log';

function loadLog() {
  return storage.load(LOG_KEY) ?? [];
}

/** Append a new entry. Entries are immutable once written. */
export function appendEntry(entry) {
  const log = loadLog();
  log.push(entry);
  storage.save(LOG_KEY, log);
}

/** Read all log entries (newest first by default). */
export function readAll(newestFirst = true) {
  const log = loadLog();
  return newestFirst ? log.slice().reverse() : log;
}

/** Read entries filtered by tenantId. */
export function readByTenant(tenantId) {
  return readAll().filter((e) => e.tenantId === tenantId);
}

/** Read entries filtered by userId. */
export function readByUser(userId) {
  return readAll().filter((e) => e.userId === userId);
}

/** Count total entries. */
export function count() {
  return loadLog().length;
}

/**
 * Export log as JSON string (for backup).
 * This is read-only extraction — does not modify the log.
 */
export function exportAsJson() {
  return JSON.stringify(readAll(false), null, 2);
}
