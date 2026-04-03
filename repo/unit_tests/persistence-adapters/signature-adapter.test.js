import { describe, it, expect } from 'vitest';
import { parseSigningSecret, signConfig, verifyConfigSignature } from '../../src/layers/persistence-adapters/signature-adapter.js';

const TEST_SECRET = btoa('test-signing-secret-for-unit-tests');

describe('signature-adapter', () => {
  describe('parseSigningSecret', () => {
    it('extracts secret from key file content', () => {
      const keyFile = `-----BEGIN LOCAL SIGNING KEY-----
Key-ID: test-001
Secret: ${TEST_SECRET}
-----END LOCAL SIGNING KEY-----`;
      expect(parseSigningSecret(keyFile)).toBe(TEST_SECRET);
    });

    it('returns null for missing secret line', () => {
      expect(parseSigningSecret('no secret here')).toBeNull();
    });
  });

  describe('signConfig + verifyConfigSignature', () => {
    it('round-trips: sign then verify succeeds', async () => {
      const config = { version: 1, settings: { a: 1 } };
      const signature = await signConfig(config, TEST_SECRET);
      expect(typeof signature).toBe('string');
      expect(signature.length).toBeGreaterThan(0);

      const signed = { ...config, signature };
      expect(await verifyConfigSignature(signed, TEST_SECRET)).toBe(true);
    });

    it('rejects tampered payload', async () => {
      const config = { version: 1, settings: { a: 1 } };
      const signature = await signConfig(config, TEST_SECRET);
      const tampered = { version: 1, settings: { a: 2 }, signature };
      expect(await verifyConfigSignature(tampered, TEST_SECRET)).toBe(false);
    });

    it('rejects wrong secret', async () => {
      const config = { version: 1, settings: { a: 1 } };
      const signature = await signConfig(config, TEST_SECRET);
      const signed = { ...config, signature };
      const wrongSecret = btoa('wrong-secret');
      expect(await verifyConfigSignature(signed, wrongSecret)).toBe(false);
    });

    it('rejects forged signature', async () => {
      const config = { version: 1, settings: {}, signature: 'forged-signature' };
      expect(await verifyConfigSignature(config, TEST_SECRET)).toBe(false);
    });

    it('rejects missing signature', async () => {
      expect(await verifyConfigSignature({ version: 1 }, TEST_SECRET)).toBe(false);
    });

    it('rejects null config', async () => {
      expect(await verifyConfigSignature(null, TEST_SECRET)).toBe(false);
    });

    it('signature is deterministic for same payload', async () => {
      const config = { version: 1, settings: { x: true } };
      const sig1 = await signConfig(config, TEST_SECRET);
      const sig2 = await signConfig(config, TEST_SECRET);
      expect(sig1).toBe(sig2);
    });

    it('signature differs for different payloads', async () => {
      const sig1 = await signConfig({ version: 1, settings: {} }, TEST_SECRET);
      const sig2 = await signConfig({ version: 2, settings: {} }, TEST_SECRET);
      expect(sig1).not.toBe(sig2);
    });
  });
});
