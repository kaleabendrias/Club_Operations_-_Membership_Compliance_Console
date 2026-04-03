import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getConfig, importConfig, getMaskedValue, getSensitiveFields,
  encryptField, decryptField, getAuditLog, getFullAuditLog,
  getAuditLogCount, createBackup, restoreBackup,
} from '../src/layers/application-services/compliance-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { signAppConfig } from '../test-helpers/sign-config.js';

describe('compliance-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('config management', () => {
    it('getConfig returns seeded config', async () => {
      const cfg = await getConfig();
      expect(cfg.version).toBe(1);
      expect(cfg.settings).toBeTruthy();
    });

    it('importConfig validates and applies', async () => {
      await signIn('admin', 'admin123');
      const newConfig = await signAppConfig({
        version: 2,
        settings: { checkin: { lateThresholdMinutes: 5 } },
      });
      const r = await importConfig(JSON.stringify(newConfig));
      expect(r.ok).toBe(true);
      expect((await getConfig()).version).toBe(2);
    });

    it('importConfig rejects bad JSON', async () => {
      await signIn('admin', 'admin123');
      expect((await importConfig('not json')).ok).toBe(false);
    });

    it('importConfig rejects downgrade', async () => {
      await signIn('admin', 'admin123');
      const v2 = await signAppConfig({ version: 2, settings: {} });
      await importConfig(JSON.stringify(v2));
      const v1 = await signAppConfig({ version: 1, settings: {} });
      const r = await importConfig(JSON.stringify(v1));
      expect(r.ok).toBe(false);
    });

    it('importConfig rejects bad signature', async () => {
      await signIn('admin', 'admin123');
      const r = await importConfig(JSON.stringify({
        version: 2, signature: 'wrong', settings: {},
      }));
      expect(r.ok).toBe(false);
    });

    it('importConfig requires admin', async () => {
      await signIn('frontdesk', 'desk123');
      const cfg = await signAppConfig({ version: 2, settings: {} });
      const r = await importConfig(JSON.stringify(cfg));
      expect(r.ok).toBe(false);
    });

    it('importConfig requires sign-in', async () => {
      expect((await importConfig('{}')).ok).toBe(false);
    });
  });

  describe('sensitive field masking', () => {
    it('masks DOB', () => {
      expect(getMaskedValue('dob', '03/15/1990')).toContain('**');
    });
    it('masks storedValue', () => {
      expect(getMaskedValue('storedValue', 100)).toBe('$*.**');
    });
    it('lists sensitive fields', () => {
      const fields = getSensitiveFields();
      expect(fields).toContain('dob');
      expect(fields).toContain('storedValue');
    });
  });

  describe('encryption round-trip (admin only)', () => {
    it('encrypts and decrypts field when admin', async () => {
      await signIn('admin', 'admin123');
      const encrypted = await encryptField('sensitive-data');
      expect(encrypted.iv).toBeTruthy();
      expect(encrypted.ciphertext).toBeTruthy();
      const result = await decryptField(encrypted.iv, encrypted.ciphertext);
      expect(result.plaintext).toBe('sensitive-data');
    });

    it('encrypt requires admin', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await encryptField('test');
      expect(r.error).toBeTruthy();
    });

    it('decrypt requires admin', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await decryptField('iv', 'ct');
      expect(r.error).toBeTruthy();
    });

    it('encrypt requires sign-in', async () => {
      const r = await encryptField('test');
      expect(r.error).toBeTruthy();
    });
  });

  describe('audit log', () => {
    it('returns empty when not signed in', () => {
      expect(getAuditLog()).toEqual([]);
    });

    it('returns entries for admin', async () => {
      await signIn('admin', 'admin123');
      const cfg = await signAppConfig({ version: 2, settings: {} });
      await importConfig(JSON.stringify(cfg));
      const log = getAuditLog();
      expect(log.length).toBeGreaterThan(0);
    });

    it('getFullAuditLog works', async () => {
      await signIn('admin', 'admin123');
      expect(Array.isArray(getFullAuditLog())).toBe(true);
    });

    it('getAuditLogCount returns number for admin', async () => {
      await signIn('admin', 'admin123');
      expect(typeof getAuditLogCount()).toBe('number');
    });

    it('getAuditLogCount returns 0 when not signed in', () => {
      expect(getAuditLogCount()).toBe(0);
    });

    it('getAuditLogCount returns 0 for Coach', async () => {
      await signIn('coach', 'coach123');
      expect(getAuditLogCount()).toBe(0);
    });

    it('Coach cannot view audit log', async () => {
      await signIn('coach', 'coach123');
      expect(getAuditLog()).toEqual([]);
    });
  });

  describe('audit log edge cases', () => {
    it('Auditor can view audit log', async () => {
      await signIn('auditor', 'audit123');
      expect(Array.isArray(getAuditLog())).toBe(true);
    });

    it('Auditor can view full audit log', async () => {
      await signIn('auditor', 'audit123');
      expect(Array.isArray(getFullAuditLog())).toBe(true);
    });

    it('Full audit log not signed in returns empty', () => {
      expect(getFullAuditLog()).toEqual([]);
    });
  });

  describe('backup/recovery', () => {
    it('creates and restores encrypted backup', async () => {
      await signIn('admin', 'admin123');
      const cfg = await signAppConfig({ version: 2, settings: { custom: true } });
      await importConfig(JSON.stringify(cfg));

      const { backup, error } = await createBackup();
      expect(error).toBeNull();
      expect(backup).toBeTruthy();
      expect(backup.version).toBe(1);
      expect(backup.iv).toBeTruthy();
      expect(backup.ciphertext).toBeTruthy();

      // Clear app data but preserve the crypto salt so the same passphrase
      // produces the same derived key
      const salt = localStorage.getItem('lspa_crypto_salt');
      localStorage.clear();
      if (salt) localStorage.setItem('lspa_crypto_salt', salt);

      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);
    });

    it('restore rejects invalid backup', async () => {
      await signIn('admin', 'admin123');
      const r = await restoreBackup('not json');
      expect(r.ok).toBe(false);
    });

    it('restore rejects missing fields', async () => {
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify({ version: 1 }));
      expect(r.ok).toBe(false);
    });

    it('backup requires admin', async () => {
      await signIn('frontdesk', 'desk123');
      const { error } = await createBackup();
      expect(error).toBeTruthy();
    });

    it('backup requires sign-in', async () => {
      const { error } = await createBackup();
      expect(error).toBeTruthy();
    });

    it('restore requires sign-in', async () => {
      const r = await restoreBackup('{}');
      expect(r.ok).toBe(false);
    });

    it('restore requires admin role', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await restoreBackup(JSON.stringify({ version: 1, iv: 'x', ciphertext: 'y' }));
      expect(r.ok).toBe(false);
    });

    it('restore rejects incompatible version', async () => {
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify({ version: 999, iv: 'x', ciphertext: 'y' }));
      expect(r.ok).toBe(false);
      expect(r.error).toContain('not compatible');
    });

    it('restore rejects broken ciphertext', async () => {
      await signIn('admin', 'admin123');
      const { backup } = await createBackup();
      const modified = JSON.parse(JSON.stringify(backup));
      modified.ciphertext = 'totally_broken';
      const r = await restoreBackup(JSON.stringify(modified));
      expect(r.ok).toBe(false);
    });
  });
});
