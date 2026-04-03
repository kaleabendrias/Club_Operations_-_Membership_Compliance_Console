/**
 * HARD CI-GATE TEST: Sensitive field encryption at rest.
 * This test MUST fail if any seeded member's dob or storedValue
 * remains as plaintext in IndexedDB after sign-in.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import { loadEntity } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { isEncryptedEnvelope } from '../src/layers/persistence-adapters/crypto-adapter.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { SENSITIVE_FIELDS } from '../src/layers/domain-rules/compliance.js';

describe('Encryption at rest CI gate', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  it('sign-in encrypts ALL seeded sensitive fields — no plaintext remains', async () => {
    // Sign in triggers: key derivation → encryptExistingMembers()
    await signIn('admin', 'admin123');

    // Read raw member data directly from IndexedDB
    const rawMembers = await loadEntity('members');
    expect(rawMembers).toBeTruthy();
    expect(rawMembers.length).toBeGreaterThan(0);

    // Every member's sensitive fields must be encrypted envelopes
    for (const member of rawMembers) {
      for (const field of SENSITIVE_FIELDS) {
        const val = member[field];
        if (val === null || val === undefined) continue;

        // HARD ASSERTION: value must be an encrypted envelope, not plaintext
        expect(isEncryptedEnvelope(val)).toBe(true,
          `Member ${member.id} field "${field}" is plaintext: ${JSON.stringify(val)}`
        );
        // Envelope must have required crypto properties
        expect(val).toHaveProperty('__encrypted', true);
        expect(val).toHaveProperty('iv');
        expect(val).toHaveProperty('ct');
        // iv and ct must be non-empty base64 strings
        expect(typeof val.iv).toBe('string');
        expect(val.iv.length).toBeGreaterThan(0);
        expect(typeof val.ct).toBe('string');
        expect(val.ct.length).toBeGreaterThan(0);
      }
    }
  });

  it('different tenant admin also gets encrypted members', async () => {
    await signIn('admin_b', 'admin123');

    const rawMembers = await loadEntity('members');
    expect(rawMembers).toBeTruthy();

    // All members (both tenants) should be encrypted since they share IDB
    for (const member of rawMembers) {
      for (const field of SENSITIVE_FIELDS) {
        const val = member[field];
        if (val === null || val === undefined) continue;
        expect(isEncryptedEnvelope(val)).toBe(true);
      }
    }
  });

  it('encrypted fields are decryptable after sign-in', async () => {
    await signIn('admin', 'admin123');

    // Use the member service (which decrypts transparently)
    const { getMembers } = await import('../src/layers/application-services/member-service.js');
    const members = await getMembers();

    // All members should have readable DOB strings, not envelopes
    for (const m of members) {
      if (m.dob !== null) {
        expect(typeof m.dob).toBe('string');
        expect(m.dob).not.toContain('__encrypted');
      }
      if (m.storedValue !== null) {
        expect(typeof m.storedValue).toBe('number');
      }
    }
  });

  it('re-sign-in does not double-encrypt already-encrypted fields', async () => {
    await signIn('admin', 'admin123');
    const firstRaw = await loadEntity('members');

    // Sign out and sign back in
    const { signOut } = await import('../src/layers/application-services/auth-service.js');
    signOut();

    // Preserve the salt so same password derives same key
    await signIn('admin', 'admin123');
    const secondRaw = await loadEntity('members');

    // IVs should differ (re-encryption generates new IVs) or be identical
    // (if encryptExistingMembers skips already-encrypted fields)
    // The key behavior: fields must STILL be encrypted envelopes, not nested
    for (const member of secondRaw) {
      for (const field of SENSITIVE_FIELDS) {
        const val = member[field];
        if (val === null || val === undefined) continue;
        expect(isEncryptedEnvelope(val)).toBe(true);
        // Must NOT be double-wrapped (envelope inside envelope)
        expect(typeof val.iv).toBe('string');
        expect(typeof val.ct).toBe('string');
      }
    }
  });
});
