import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getConfig, importConfig, getMaskedValue, getSensitiveFields,
  encryptField, decryptField, getAuditLog, getFullAuditLog,
  getAuditLogCount, createBackup, restoreBackup,
} from '../src/layers/application-services/compliance-service.js';
import { clearAll, saveEntity, loadEntity } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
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
    it('returns empty when not signed in', async () => {
      expect(await getAuditLog()).toEqual([]);
    });

    it('returns entries for admin', async () => {
      await signIn('admin', 'admin123');
      const cfg = await signAppConfig({ version: 2, settings: {} });
      await importConfig(JSON.stringify(cfg));
      const log = await getAuditLog();
      expect(log.length).toBeGreaterThan(0);
    });

    it('getFullAuditLog works', async () => {
      await signIn('admin', 'admin123');
      expect(Array.isArray(await getFullAuditLog())).toBe(true);
    });

    it('getFullAuditLog is scoped to session tenant', async () => {
      await signIn('admin', 'admin123');
      const full = await getFullAuditLog();
      full.forEach((e) => expect(e.tenantId).toBe('tenant-a'));
    });

    it('getAuditLogCount returns number for admin', async () => {
      await signIn('admin', 'admin123');
      expect(typeof await getAuditLogCount()).toBe('number');
    });

    it('getAuditLogCount returns 0 when not signed in', async () => {
      expect(await getAuditLogCount()).toBe(0);
    });

    it('getAuditLogCount returns 0 for Coach', async () => {
      await signIn('coach', 'coach123');
      expect(await getAuditLogCount()).toBe(0);
    });

    it('Coach cannot view audit log', async () => {
      await signIn('coach', 'coach123');
      expect(await getAuditLog()).toEqual([]);
    });
  });

  describe('audit log edge cases', () => {
    it('Auditor can view audit log', async () => {
      await signIn('auditor', 'audit123');
      expect(Array.isArray(await getAuditLog())).toBe(true);
    });

    it('Auditor can view full audit log', async () => {
      await signIn('auditor', 'audit123');
      expect(Array.isArray(await getFullAuditLog())).toBe(true);
    });

    it('Full audit log not signed in returns empty', async () => {
      expect(await getFullAuditLog()).toEqual([]);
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

      // Clear app data but preserve both the crypto salt and the per-installation
      // passphrase so the same derived key can be reproduced on restore.
      const salt = localStorage.getItem('lspa_crypto_salt');
      const passphrase = localStorage.getItem('lspa_enc_passphrase');
      localStorage.clear();
      if (salt) localStorage.setItem('lspa_crypto_salt', salt);
      if (passphrase) localStorage.setItem('lspa_enc_passphrase', passphrase);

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

  describe('backup restore — audit log recovery', () => {
    async function clearAndKeepCrypto() {
      const salt = localStorage.getItem('lspa_crypto_salt');
      const passphrase = localStorage.getItem('lspa_enc_passphrase');
      localStorage.clear();
      await clearAll();
      if (salt) localStorage.setItem('lspa_crypto_salt', salt);
      if (passphrase) localStorage.setItem('lspa_enc_passphrase', passphrase);
    }

    it('audit log entries are restored from backup', async () => {
      await signIn('admin', 'admin123');
      // Trigger some audit entries (sign-in creates one)
      const logBefore = await getAuditLog();
      expect(logBefore.length).toBeGreaterThan(0);

      const { backup } = await createBackup();
      expect(backup).toBeTruthy();

      await clearAndKeepCrypto();
      await signIn('admin', 'admin123');
      // After clear, only the new sign-in entry exists
      const countAfterClear = (await getAuditLog()).length;

      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);

      // After restore, log must contain entries from the backup
      const logAfterRestore = await getAuditLog();
      expect(logAfterRestore.length).toBeGreaterThan(countAfterClear);
    });
  });

  describe('backup entity sanitizer — key-by-key tenant isolation', () => {
    beforeEach(async () => {
      localStorage.clear();
      sessionStorage.clear();
      await clearAll();
    });

    // Helper: clear IDB + localStorage but keep crypto material so restore works
    async function clearAndKeepCrypto() {
      const salt = localStorage.getItem('lspa_crypto_salt');
      const passphrase = localStorage.getItem('lspa_enc_passphrase');
      localStorage.clear();
      await clearAll();
      if (salt) localStorage.setItem('lspa_crypto_salt', salt);
      if (passphrase) localStorage.setItem('lspa_enc_passphrase', passphrase);
    }

    it('excludes cross-tenant object entity with tenantId mismatch', async () => {
      await signIn('admin', 'admin123');
      // Store an object belonging to tenant-b inside tenant-a's session
      await saveEntity('some_singleton', { tenantId: 'tenant-b', secret: 'x' });

      const { backup } = await createBackup();
      expect(backup).toBeTruthy();

      await clearAndKeepCrypto();
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);
      // Cross-tenant singleton must not appear after restore
      expect(await loadEntity('some_singleton')).toBeNull();
    });

    it('excludes unknown non-tenanted object not in the neutral allowlist', async () => {
      await signIn('admin', 'admin123');
      // Unknown key with no tenantId — not in BACKUP_NEUTRAL_KEYS
      await saveEntity('mystery_store', { foo: 'bar' });

      const { backup } = await createBackup();
      expect(backup).toBeTruthy();

      await clearAndKeepCrypto();
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);
      // mystery_store was sanitized out — must not appear after restore
      expect(await loadEntity('mystery_store')).toBeNull();
    });

    it('includes whitelisted tenant-neutral config key (app_config) in backup', async () => {
      await signIn('admin', 'admin123');
      // Trigger lazy seeding of app_config so it exists in the entity store
      await getConfig();

      const { backup } = await createBackup();
      expect(backup).toBeTruthy();

      await clearAndKeepCrypto();
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);
      // app_config is in BACKUP_NEUTRAL_KEYS — must survive backup/restore
      expect(await loadEntity('app_config')).not.toBeNull();
    });

    it('array entities strip cross-tenant items before backup', async () => {
      await signIn('admin', 'admin123');
      await saveEntity('members', [
        { id: 'm1', tenantId: 'tenant-a', firstName: 'Alice' },
        { id: 'm2', tenantId: 'tenant-b', firstName: 'Bob' },
      ]);

      const { backup } = await createBackup();
      expect(backup).toBeTruthy();

      await clearAndKeepCrypto();
      await signIn('admin', 'admin123');
      const r = await restoreBackup(JSON.stringify(backup));
      expect(r.ok).toBe(true);
      const restored = await loadEntity('members');
      expect(Array.isArray(restored)).toBe(true);
      expect(restored.every((m) => m.tenantId === 'tenant-a')).toBe(true);
      expect(restored.find((m) => m.id === 'm2')).toBeUndefined();
    });
  });
});
