import { describe, it, expect, beforeEach } from 'vitest';
import {
  deriveKey, hasKey, clearKey, encrypt, decrypt,
  encryptBackup, decryptBackup, encryptField, decryptField, isEncryptedEnvelope,
} from '../../src/layers/persistence-adapters/crypto-adapter.js';

describe('crypto-adapter', () => {
  beforeEach(() => {
    clearKey();
    sessionStorage.clear();
    localStorage.removeItem('lspa_crypto_salt');
  });

  describe('key derivation (PBKDF2)', () => {
    it('deriveKey creates a session key', async () => {
      expect(hasKey()).toBe(false);
      await deriveKey('test-passphrase');
      expect(hasKey()).toBe(true);
    });

    it('clearKey removes the session key', async () => {
      await deriveKey('test-passphrase');
      clearKey();
      expect(hasKey()).toBe(false);
    });

    it('same passphrase produces same key (deterministic with salt)', async () => {
      await deriveKey('my-password');
      const { iv, ciphertext } = await encrypt('hello');
      clearKey();
      // Re-derive with same passphrase — should decrypt successfully
      await deriveKey('my-password');
      const result = await decrypt(iv, ciphertext);
      expect(result).toBe('hello');
    });

    it('different passphrase cannot decrypt', async () => {
      await deriveKey('password-a');
      const { iv, ciphertext } = await encrypt('secret');
      clearKey();
      await deriveKey('password-b');
      await expect(decrypt(iv, ciphertext)).rejects.toThrow();
    });
  });

  describe('encrypt/decrypt round-trip', () => {
    beforeEach(async () => { await deriveKey('test-pass'); });

    it('encrypts and decrypts a string', async () => {
      const plain = 'Hello, World!';
      const { iv, ciphertext } = await encrypt(plain);
      expect(iv).toBeTruthy();
      expect(ciphertext).toBeTruthy();
      const result = await decrypt(iv, ciphertext);
      expect(result).toBe(plain);
    });

    it('produces different ciphertext each time (random IV)', async () => {
      const a = await encrypt('test');
      const b = await encrypt('test');
      expect(a.ciphertext).not.toBe(b.ciphertext);
    });
  });

  describe('encryptBackup/decryptBackup round-trip', () => {
    beforeEach(async () => { await deriveKey('test-pass'); });

    it('round-trips an object', async () => {
      const data = { tenantId: 't1', keys: ['a', 'b'], nested: { x: 1 } };
      const encrypted = await encryptBackup(data);
      const result = await decryptBackup(encrypted.iv, encrypted.ciphertext);
      expect(result).toEqual(data);
    });
  });

  describe('encryptField/decryptField', () => {
    beforeEach(async () => { await deriveKey('test-pass'); });

    it('creates an encrypted envelope', async () => {
      const envelope = await encryptField('sensitive');
      expect(envelope.__encrypted).toBe(true);
      expect(envelope.iv).toBeTruthy();
      expect(envelope.ct).toBeTruthy();
    });

    it('decrypts an encrypted envelope', async () => {
      const envelope = await encryptField('sensitive');
      const result = await decryptField(envelope);
      expect(result).toBe('sensitive');
    });

    it('returns non-envelope values as-is', async () => {
      expect(await decryptField('plain')).toBe('plain');
      expect(await decryptField(null)).toBeNull();
      expect(await decryptField(42)).toBe(42);
    });
  });

  describe('isEncryptedEnvelope', () => {
    it('detects encrypted envelopes', () => {
      expect(isEncryptedEnvelope({ __encrypted: true, iv: 'a', ct: 'b' })).toBe(true);
    });
    it('rejects non-envelopes', () => {
      expect(isEncryptedEnvelope(null)).toBe(false);
      expect(isEncryptedEnvelope('string')).toBe(false);
      expect(isEncryptedEnvelope({ foo: 'bar' })).toBe(false);
    });
  });

  describe('no key error', () => {
    it('encrypt throws when no key derived', async () => {
      await expect(encrypt('test')).rejects.toThrow('No encryption key');
    });
  });
});
