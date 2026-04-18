/**
 * Domain rules: Compliance — config validation, audit logging, encryption rules.
 * Pure functions — no I/O, no Web Crypto calls.
 */

/**
 * Validate a signed config import.
 * The config object must have { version, signature, settings }.
 * The signature must be a base64-encoded string.
 * Backward compatibility: new version must be >= current version.
 */
export function validateConfigImport(imported, currentVersion) {
  if (!imported || typeof imported !== 'object') {
    return { ok: false, error: 'Invalid config format' };
  }
  if (typeof imported.version !== 'number') {
    return { ok: false, error: 'Config must include a numeric version' };
  }
  if (!imported.signature || typeof imported.signature !== 'string') {
    return { ok: false, error: 'Config must include a signature string' };
  }
  if (imported.version < currentVersion) {
    return { ok: false, error: `Cannot downgrade config from v${currentVersion} to v${imported.version}` };
  }
  if (!imported.settings || typeof imported.settings !== 'object') {
    return { ok: false, error: 'Config must include a settings object' };
  }
  return { ok: true, error: null };
}

/**
 * Structural check that a config object has a non-empty signature field.
 * Actual cryptographic verification (HMAC-SHA256) is performed by the
 * application service layer via the signature adapter.
 */
export function hasValidSignatureField(config) {
  return !!(config?.signature && typeof config.signature === 'string' && config.signature.length > 0);
}

/**
 * Build an immutable audit log entry.
 */
export function createAuditEntry(action, userId, tenantId, detail, sensitiveFields = []) {
  return Object.freeze({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    action,
    userId,
    tenantId,
    detail,
    sensitiveFields: Object.freeze([...sensitiveFields]),
  });
}

/**
 * Sensitive field definitions — which member fields need encryption/masking.
 */
export const SENSITIVE_FIELDS = Object.freeze(['dob', 'storedValue', 'idNumber']);

/**
 * Mask a value for UI display.
 */
export function maskValue(fieldName, value) {
  if (value === null || value === undefined) return '***';
  switch (fieldName) {
    case 'dob': {
      const str = String(value);
      return str.length >= 6 ? `**/**/` + str.slice(-4) : '***';
    }
    case 'storedValue':
      return '$*.**';
    case 'idNumber': {
      const str = String(value);
      return str.length > 4 ? '****' + str.slice(-4) : '****';
    }
    default:
      return '***';
  }
}

/**
 * Validate backup data structure for restore.
 */
export function validateBackupStructure(backup) {
  if (!backup || typeof backup !== 'object') {
    return { ok: false, error: 'Invalid backup format' };
  }
  if (!backup.version || typeof backup.version !== 'number') {
    return { ok: false, error: 'Backup must include a numeric version' };
  }
  if (!backup.iv || !backup.ciphertext) {
    return { ok: false, error: 'Backup must include iv and ciphertext fields' };
  }
  return { ok: true, error: null };
}

/**
 * Check backward compatibility of backup version.
 */
export function isBackupCompatible(backupVersion, currentVersion) {
  return backupVersion <= currentVersion;
}
