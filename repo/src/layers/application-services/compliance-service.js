/**
 * Application service: Compliance — config management, encryption, audit, backup.
 * Config and audit log are both stored in IndexedDB (audit_log store is append-only).
 */

import {
  validateConfigImport, createAuditEntry,
  maskValue, SENSITIVE_FIELDS, validateBackupStructure, isBackupCompatible,
} from '../domain-rules/compliance.js';
import * as idb from '../persistence-adapters/indexeddb-adapter.js';
import * as auditLog from '../persistence-adapters/audit-log-adapter.js';
import * as cryptoAdapter from '../persistence-adapters/crypto-adapter.js';
import { verifyConfigSignature } from '../persistence-adapters/signature-adapter.js';
import { loadSeedConfig, loadChannelKey } from '../persistence-adapters/seed-loader.js';
import { parseSigningSecret } from '../persistence-adapters/signature-adapter.js';
import { authorize, authorizeWithLog, getSession } from './auth-service.js';

const CONFIG_KEY = 'app_config';
const BACKUP_VERSION = 1;

// Entity keys whose values are tenant-neutral (no tenantId field) and safe to include
// in any tenant's backup. Everything else requires explicit tenant ownership.
const BACKUP_NEUTRAL_KEYS = new Set([
  'app_config', 'business_config', 'field_templates',
]);

/**
 * Sanitize a single entity store value for inclusion in a tenant-scoped backup.
 * Returns the sanitized value, or undefined if the value should be excluded.
 */
function sanitizeEntityForBackup(key, value, tenantId) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.filter((item) => !item.tenantId || item.tenantId === tenantId);
  }
  if (typeof value === 'object') {
    if ('tenantId' in value) {
      return value.tenantId === tenantId ? value : undefined;
    }
    // Non-tenanted object: only include if it's a known tenant-neutral config key
    return BACKUP_NEUTRAL_KEYS.has(key) ? value : undefined;
  }
  // Primitive scalars are inherently neutral
  return value;
}

// ── Config management ───────────────────────────────────

async function loadConfig() {
  const cfg = await idb.loadEntity(CONFIG_KEY);
  if (cfg) return cfg;
  const seed = loadSeedConfig();
  await idb.saveEntity(CONFIG_KEY, seed);
  return seed;
}

export async function getConfig() {
  return loadConfig();
}

export async function importConfig(jsonString) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = await authorizeWithLog('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return { ok: false, error: auth.reason };

  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, error: 'Invalid JSON' };
  }

  const current = await loadConfig();
  const check = validateConfigImport(parsed, current.version);
  if (!check.ok) return { ok: false, error: check.error };

  const keyFile = loadChannelKey('app-config');
  const secret = keyFile ? parseSigningSecret(keyFile) : null;
  if (!secret || !(await verifyConfigSignature(parsed, secret))) {
    return { ok: false, error: 'Config signature verification failed' };
  }

  await idb.saveEntity(CONFIG_KEY, parsed);

  await auditLog.appendEntry(createAuditEntry(
    'compliance:config-import', session.userId, session.tenantId,
    `Imported config v${parsed.version} (was v${current.version})`,
  ));

  return { ok: true, error: null };
}

// ── Sensitive field masking ─────────────────────────────

export function getMaskedValue(fieldName, value) {
  return maskValue(fieldName, value);
}

export function getSensitiveFields() {
  return [...SENSITIVE_FIELDS];
}

// ── Encryption demo (for Compliance UI tab) ─────────────

export async function encryptField(plaintext) {
  const session = getSession();
  if (!session) return { error: 'Not signed in' };
  const auth = authorize('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return { error: auth.reason };
  return cryptoAdapter.encrypt(String(plaintext));
}

export async function decryptField(iv, ciphertext) {
  const session = getSession();
  if (!session) return { error: 'Not signed in' };
  const auth = authorize('compliance:manage', { tenantId: session.tenantId });
  if (!auth.allowed) return { error: auth.reason };
  try {
    const result = await cryptoAdapter.decrypt(iv, ciphertext);
    return { plaintext: result, error: null };
  } catch {
    return { plaintext: null, error: 'Decryption failed' };
  }
}

// ── Audit log access ────────────────────────────────────

export async function getAuditLog() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('audit:view', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  return auditLog.readByTenant(session.tenantId);
}

export async function getFullAuditLog() {
  const session = getSession();
  if (!session) return [];
  const auth = authorize('audit:view', { tenantId: session.tenantId });
  if (!auth.allowed) return [];
  return auditLog.readByTenant(session.tenantId);
}

export async function getAuditLogCount() {
  const session = getSession();
  if (!session) return 0;
  const auth = authorize('audit:view', { tenantId: session.tenantId });
  if (!auth.allowed) return 0;
  return auditLog.countByTenant(session.tenantId);
}

// ── Encrypted backup / recovery ─────────────────────────

export async function createBackup() {
  const session = getSession();
  if (!session) return { backup: null, error: 'Not signed in' };

  const auth = authorize('compliance:backup', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied compliance:backup (createBackup)`,
    ));
    return { backup: null, error: auth.reason };
  }

  const data = {
    tenantId: session.tenantId,
    timestamp: new Date().toISOString(),
    entities: {},
  };

  // Backup entity store keys using the strict per-key tenant sanitizer.
  // Unknown entity types with no tenantId are excluded unless explicitly whitelisted.
  const keys = await idb.entityKeys();
  for (const key of keys) {
    const raw = await idb.loadEntity(key);
    const sanitized = sanitizeEntityForBackup(key, raw, session.tenantId);
    if (sanitized !== undefined) {
      data.entities[key] = sanitized;
    }
  }

  data.auditLog = await auditLog.readByTenant(session.tenantId);

  const encrypted = await cryptoAdapter.encryptBackup(data);
  const backup = {
    version: BACKUP_VERSION,
    ...encrypted,
    createdAt: data.timestamp,
    tenantId: session.tenantId,
  };

  await auditLog.appendEntry(createAuditEntry(
    'compliance:backup', session.userId, session.tenantId,
    `Created encrypted backup (${keys.length} entity keys)`,
  ));

  return { backup, error: null };
}

export async function restoreBackup(backupJson) {
  const session = getSession();
  if (!session) return { ok: false, error: 'Not signed in' };

  const auth = authorize('compliance:backup', { tenantId: session.tenantId });
  if (!auth.allowed) {
    await auditLog.appendEntry(createAuditEntry(
      'auth:denied', session.userId, session.tenantId,
      `Denied compliance:backup (restoreBackup)`,
    ));
    return { ok: false, error: auth.reason };
  }

  let backup;
  try {
    backup = typeof backupJson === 'string' ? JSON.parse(backupJson) : backupJson;
  } catch {
    return { ok: false, error: 'Invalid backup JSON' };
  }

  const structCheck = validateBackupStructure(backup);
  if (!structCheck.ok) return { ok: false, error: structCheck.error };

  if (!isBackupCompatible(backup.version, BACKUP_VERSION)) {
    return { ok: false, error: `Backup v${backup.version} is not compatible with current v${BACKUP_VERSION}` };
  }

  let data;
  try {
    data = await cryptoAdapter.decryptBackup(backup.iv, backup.ciphertext);
  } catch {
    return { ok: false, error: 'Decryption failed — key may have changed since backup was created' };
  }

  if (data.tenantId !== session.tenantId) {
    return { ok: false, error: 'Backup belongs to a different tenant' };
  }

  // Restore entity store keys
  for (const [key, value] of Object.entries(data.entities ?? {})) {
    await idb.saveEntity(key, value);
  }

  // Restore audit log entries (saveAuditEntry uses put — idempotent on duplicate IDs)
  if (Array.isArray(data.auditLog)) {
    for (const entry of data.auditLog) {
      await auditLog.appendEntry(entry);
    }
  }

  await auditLog.appendEntry(createAuditEntry(
    'compliance:restore', session.userId, session.tenantId,
    `Restored backup from ${data.timestamp}`,
  ));

  return { ok: true, error: null };
}
