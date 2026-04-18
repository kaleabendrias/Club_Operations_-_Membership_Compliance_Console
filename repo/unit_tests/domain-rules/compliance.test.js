import { describe, it, expect } from 'vitest';
import {
  validateConfigImport, hasValidSignatureField, createAuditEntry,
  maskValue, validateBackupStructure, isBackupCompatible, SENSITIVE_FIELDS,
} from '../../src/layers/domain-rules/compliance.js';

describe('compliance domain rules', () => {
  describe('validateConfigImport', () => {
    const valid = { version: 2, signature: 'abc', settings: { a: 1 } };

    it('accepts valid config with higher version', () => {
      expect(validateConfigImport(valid, 1).ok).toBe(true);
    });
    it('accepts same version', () => {
      expect(validateConfigImport(valid, 2).ok).toBe(true);
    });
    it('rejects downgrade', () => {
      expect(validateConfigImport({ ...valid, version: 1 }, 2).ok).toBe(false);
    });
    it('rejects missing version', () => {
      expect(validateConfigImport({ signature: 'x', settings: {} }, 1).ok).toBe(false);
    });
    it('rejects missing signature', () => {
      expect(validateConfigImport({ version: 1, settings: {} }, 1).ok).toBe(false);
    });
    it('rejects missing settings', () => {
      expect(validateConfigImport({ version: 1, signature: 'x' }, 1).ok).toBe(false);
    });
    it('rejects null', () => {
      expect(validateConfigImport(null, 1).ok).toBe(false);
    });
    it('rejects non-object', () => {
      expect(validateConfigImport('string', 1).ok).toBe(false);
    });
    it('rejects non-numeric version', () => {
      expect(validateConfigImport({ version: 'a', signature: 'x', settings: {} }, 1).ok).toBe(false);
    });
  });

  describe('hasValidSignatureField', () => {
    it('accepts non-empty signature string', () => {
      expect(hasValidSignatureField({ signature: 'abc123' })).toBe(true);
    });
    it('rejects empty signature', () => {
      expect(hasValidSignatureField({ signature: '' })).toBe(false);
    });
    it('rejects null signature', () => {
      expect(hasValidSignatureField({ signature: null })).toBe(false);
    });
    it('rejects missing signature', () => {
      expect(hasValidSignatureField({})).toBe(false);
    });
    it('rejects null config', () => {
      expect(hasValidSignatureField(null)).toBe(false);
    });
  });

  describe('createAuditEntry', () => {
    it('creates frozen entry with timestamp', () => {
      const e = createAuditEntry('test', 'u1', 't1', 'detail');
      expect(Object.isFrozen(e)).toBe(true);
      expect(e.action).toBe('test');
      expect(e.userId).toBe('u1');
      expect(e.tenantId).toBe('t1');
      expect(e.timestamp).toBeTruthy();
      expect(e.id).toMatch(/^aud-/);
    });
    it('freezes sensitiveFields', () => {
      const e = createAuditEntry('t', 'u', 't', 'd', ['dob']);
      expect(Object.isFrozen(e.sensitiveFields)).toBe(true);
    });
  });

  describe('maskValue', () => {
    it('masks DOB keeping year', () => {
      expect(maskValue('dob', '03/15/1990')).toBe('**/**/1990');
    });
    it('masks stored value', () => {
      expect(maskValue('storedValue', 150)).toBe('$*.**');
    });
    it('masks null as ***', () => {
      expect(maskValue('dob', null)).toBe('***');
    });
    it('masks unknown field', () => {
      expect(maskValue('other', 'x')).toBe('***');
    });
    it('masks short DOB', () => {
      expect(maskValue('dob', '123')).toBe('***');
    });
    it('masks idNumber keeping last 4 chars', () => {
      expect(maskValue('idNumber', 'DL4829301')).toBe('****9301');
    });
    it('masks short idNumber to ****', () => {
      expect(maskValue('idNumber', '123')).toBe('****');
    });
    it('masks null idNumber as ***', () => {
      expect(maskValue('idNumber', null)).toBe('***');
    });
  });

  describe('validateBackupStructure', () => {
    it('accepts valid backup', () => {
      expect(validateBackupStructure({ version: 1, iv: 'x', ciphertext: 'y' }).ok).toBe(true);
    });
    it('rejects null', () => {
      expect(validateBackupStructure(null).ok).toBe(false);
    });
    it('rejects missing version', () => {
      expect(validateBackupStructure({ iv: 'x', ciphertext: 'y' }).ok).toBe(false);
    });
    it('rejects missing iv', () => {
      expect(validateBackupStructure({ version: 1, ciphertext: 'y' }).ok).toBe(false);
    });
    it('rejects missing ciphertext', () => {
      expect(validateBackupStructure({ version: 1, iv: 'x' }).ok).toBe(false);
    });
  });

  describe('isBackupCompatible', () => {
    it('compatible when same version', () => {
      expect(isBackupCompatible(1, 1)).toBe(true);
    });
    it('compatible when older', () => {
      expect(isBackupCompatible(1, 2)).toBe(true);
    });
    it('incompatible when newer', () => {
      expect(isBackupCompatible(3, 2)).toBe(false);
    });
  });

  describe('SENSITIVE_FIELDS', () => {
    it('is frozen', () => expect(Object.isFrozen(SENSITIVE_FIELDS)).toBe(true));
    it('contains dob, storedValue, and idNumber', () => {
      expect(SENSITIVE_FIELDS).toContain('dob');
      expect(SENSITIVE_FIELDS).toContain('storedValue');
      expect(SENSITIVE_FIELDS).toContain('idNumber');
    });
  });
});
