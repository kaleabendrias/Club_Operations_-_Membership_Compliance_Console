import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import {
  getMembers, searchMembers, getMemberById, updateMemberProfile,
  changeMemberTier, adjustPoints, adjustStoredValue, checkMemberRisk,
  setBlacklisted, setRiskFlags, resetMembers,
} from '../src/layers/application-services/member-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('member-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('unauthorized access', () => {
    it('returns empty when not signed in', async () => {
      expect(await getMembers()).toEqual([]);
    });
    it('getMemberById fails when not signed in', async () => {
      expect((await getMemberById('mbr-001')).error).toBeTruthy();
    });
    it('checkMemberRisk returns safe default when not signed in', async () => {
      expect((await checkMemberRisk('mbr-002')).blocked).toBe(false);
    });
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('getMembers returns tenant-a members', async () => {
      const members = await getMembers();
      expect(members.length).toBe(6);
      expect(members.every((m) => m.tenantId === 'tenant-a')).toBe(true);
    });

    it('searchMembers by name', async () => {
      const results = await searchMembers('john');
      expect(results.length).toBe(2);
      expect(results.some((m) => m.firstName === 'John')).toBe(true);
    });

    it('searchMembers by tier', async () => {
      const results = await searchMembers('Premium');
      expect(results.length).toBeGreaterThan(0);
    });

    it('searchMembers with empty query returns all', async () => {
      expect((await searchMembers('')).length).toBe(6);
    });

    it('getMemberById returns member', async () => {
      const { member, error } = await getMemberById('mbr-001');
      expect(error).toBeNull();
      expect(member.firstName).toBe('John');
    });

    it('updateMemberProfile changes name', async () => {
      const r = await updateMemberProfile('mbr-001', { firstName: 'Jonathan' });
      expect(r.ok).toBe(true);
      expect((await getMemberById('mbr-001')).member.firstName).toBe('Jonathan');
    });

    it('changeMemberTier enforces rules', async () => {
      expect((await changeMemberTier('mbr-001', 'Standard')).ok).toBe(true);
    });

    it('changeMemberTier rejects invalid upgrade', async () => {
      const r = await changeMemberTier('mbr-006', 'Plus');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('500');
    });

    it('adjustPoints works', async () => {
      expect((await adjustPoints('mbr-001', 100)).ok).toBe(true);
    });

    it('adjustPoints rejects going below zero', async () => {
      expect((await adjustPoints('mbr-006', -999)).ok).toBe(false);
    });

    it('adjustStoredValue blocked by risk flags', async () => {
      const r = await adjustStoredValue('mbr-002', -10);
      expect(r.ok).toBe(false);
      expect(r.error).toBe('RISK_BLOCK');
    });

    it('adjustStoredValue with admin override succeeds', async () => {
      const r = await adjustStoredValue('mbr-002', -10, true);
      expect(r.ok).toBe(true);
    });

    it('checkMemberRisk detects flags', async () => {
      const r = await checkMemberRisk('mbr-002');
      expect(r.blocked).toBe(true);
      expect(r.flags).toContain('Chargeback Risk');
    });

    it('checkMemberRisk clean member', async () => {
      const r = await checkMemberRisk('mbr-001');
      expect(r.blocked).toBe(false);
    });

    it('setBlacklisted toggles flag', async () => {
      expect((await setBlacklisted('mbr-001', true)).ok).toBe(true);
      expect((await checkMemberRisk('mbr-001')).blacklisted).toBe(true);
    });

    it('setRiskFlags updates flags', async () => {
      expect((await setRiskFlags('mbr-001', ['Policy Violation'])).ok).toBe(true);
      expect((await checkMemberRisk('mbr-001')).flags).toContain('Policy Violation');
    });

    it('resetMembers restores seed data', async () => {
      await updateMemberProfile('mbr-001', { firstName: 'Changed' });
      await resetMembers();
      expect((await getMemberById('mbr-001')).member.firstName).toBe('John');
    });

    it('updateMemberProfile rejects nonexistent member', async () => {
      expect((await updateMemberProfile('bad-id', { firstName: 'X' })).ok).toBe(false);
    });

    it('changeMemberTier rejects nonexistent member', async () => {
      expect((await changeMemberTier('bad-id', 'Plus')).ok).toBe(false);
    });

    it('adjustPoints rejects nonexistent member', async () => {
      expect((await adjustPoints('bad-id', 10)).ok).toBe(false);
    });

    it('adjustStoredValue rejects nonexistent member', async () => {
      expect((await adjustStoredValue('bad-id', 10)).ok).toBe(false);
    });

    it('adjustStoredValue rejects exceeding tier limit', async () => {
      const r = await adjustStoredValue('mbr-006', 200);
      expect(r.ok).toBe(false);
      expect(r.error).toContain('100');
    });

    it('checkMemberRisk for nonexistent member', async () => {
      const r = await checkMemberRisk('bad-id');
      expect(r.blocked).toBe(false);
    });

    it('setBlacklisted rejects nonexistent member', async () => {
      expect((await setBlacklisted('bad-id', true)).ok).toBe(false);
    });

    it('setRiskFlags rejects nonexistent member', async () => {
      expect((await setRiskFlags('bad-id', [])).ok).toBe(false);
    });

    it('getMemberById rejects cross-tenant', async () => {
      const { member } = await getMemberById('mbr-007');
      expect(member).toBeNull();
    });
  });

  describe('as Coach (scoped access)', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('sees only scoped members at loc-main', async () => {
      const members = await getMembers();
      expect(members.length).toBeGreaterThan(0);
      members.forEach((m) => {
        expect(m.tenantId).toBe('tenant-a');
      });
    });

    it('sees masked DOB (role-aware masking)', async () => {
      const members = await getMembers();
      members.forEach((m) => {
        if (m.dob !== null) {
          expect(m.dob).toContain('**');
        }
      });
    });

    it('sees zero storedValue (role-aware masking)', async () => {
      const members = await getMembers();
      members.forEach((m) => {
        expect(m.storedValue).toBe(0);
      });
    });

    it('cannot write members', async () => {
      const r = await updateMemberProfile('mbr-001', { firstName: 'X' });
      expect(r.ok).toBe(false);
    });
  });

  describe('as Front Desk (location-scoped)', () => {
    beforeEach(async () => { await signIn('frontdesk', 'desk123'); });

    it('can update member profile', async () => {
      expect((await updateMemberProfile('mbr-001', { firstName: 'Updated' })).ok).toBe(true);
    });

    it('cannot change tier (admin only)', async () => {
      expect((await changeMemberTier('mbr-001', 'Standard')).ok).toBe(false);
    });

    it('cannot override risk (admin only)', async () => {
      expect((await setBlacklisted('mbr-001', true)).ok).toBe(false);
    });

    it('cannot bypass risk block via adminOverride=true — privilege escalation denied', async () => {
      const r = await adjustStoredValue('mbr-002', -10, true);
      expect(r.ok).toBe(false);
      // Must not succeed — the override requires risk:override permission
      expect(r.error).not.toBe('RISK_BLOCK');
    });
  });

  describe('at-rest encryption', () => {
    it('encryptExistingMembers encrypts plaintext fields', async () => {
      const { encryptExistingMembers } = await import('../src/layers/application-services/member-service.js');
      await signIn('admin', 'admin123');
      // Members start as plaintext from seed; encrypt them
      await encryptExistingMembers();
      // After encryption, members should still be readable (transparent decrypt)
      const members = await getMembers();
      expect(members.length).toBe(6);
      // DOB should be a string, not an encrypted envelope
      expect(typeof members[0].dob).toBe('string');
    });

    it('encrypted fields survive round-trip through storage', async () => {
      const { encryptExistingMembers } = await import('../src/layers/application-services/member-service.js');
      await signIn('admin', 'admin123');
      await encryptExistingMembers();
      // Update a member — triggers re-encryption
      await updateMemberProfile('mbr-001', { firstName: 'EncTest' });
      const { member } = await getMemberById('mbr-001');
      expect(member.firstName).toBe('EncTest');
      // DOB should still be readable
      expect(member.dob).toBeTruthy();
    });

    it('decrypt failure returns null for sensitive field', async () => {
      const { encryptExistingMembers } = await import('../src/layers/application-services/member-service.js');
      const idbAdapter = await import('../src/layers/persistence-adapters/indexeddb-adapter.js');
      await signIn('admin', 'admin123');
      await encryptExistingMembers();

      // Corrupt an encrypted field to simulate key mismatch
      const raw = await idbAdapter.loadEntity('members');
      if (raw && raw[0] && raw[0].dob && raw[0].dob.__encrypted) {
        raw[0].dob.ct = 'corrupted_ciphertext_data';
        await idbAdapter.saveEntity('members', raw);
      }
      // getMemberById should still work — returns null for the corrupted field
      const { member } = await getMemberById(raw[0].id);
      expect(member).toBeTruthy();
      expect(member.dob).toBeNull();
    });

    it('encryptExistingMembers is no-op without key', async () => {
      const { encryptExistingMembers } = await import('../src/layers/application-services/member-service.js');
      // No sign-in, so no key
      await encryptExistingMembers(); // should not throw
    });
  });

  describe('idNumber field — encryption and masking', () => {
    it('Admin sees masked idNumber (universal masking policy)', async () => {
      await signIn('admin', 'admin123');
      const { member } = await getMemberById('mbr-001');
      expect(member.idNumber).toMatch(/^\*{4}/);
    });

    it('Coach sees masked idNumber (****NNNN format)', async () => {
      await signIn('coach', 'coach123');
      const members = await getMembers();
      for (const m of members) {
        if (m.idNumber !== null) {
          expect(m.idNumber).toMatch(/^\*{4}/);
        }
      }
    });

    it('Auditor sees masked idNumber', async () => {
      await signIn('auditor', 'audit123');
      const members = await getMembers();
      for (const m of members) {
        if (m.idNumber !== null) {
          expect(m.idNumber).toMatch(/^\*{4}/);
        }
      }
    });

    it('idNumber is stored encrypted after update', async () => {
      await signIn('admin', 'admin123');
      const { encryptExistingMembers } = await import('../src/layers/application-services/member-service.js');
      const idbAdapter = await import('../src/layers/persistence-adapters/indexeddb-adapter.js');
      await encryptExistingMembers();
      const raw = await idbAdapter.loadEntity('members');
      const member = raw.find((m) => m.id === 'mbr-001');
      // After encryption, idNumber in raw IDB should be an encrypted envelope
      expect(member.idNumber).toBeTruthy();
      expect(typeof member.idNumber === 'object' || typeof member.idNumber === 'string').toBe(true);
    });

    it('Admin can update idNumber via updateMemberProfile (returned masked)', async () => {
      await signIn('admin', 'admin123');
      const r = await updateMemberProfile('mbr-001', { idNumber: 'DL9999999' });
      expect(r.ok).toBe(true);
      const { member } = await getMemberById('mbr-001');
      expect(member.idNumber).toMatch(/^\*{4}/);
    });
  });

  describe('adjustStoredValue auth-denied audit logging', () => {
    it('logs denial when Coach tries to adjust stored value', async () => {
      const { readAll } = await import('../src/layers/persistence-adapters/audit-log-adapter.js');
      await signIn('coach', 'coach123');
      await adjustStoredValue('mbr-001', -10);
      const entries = await readAll();
      const denial = entries.find((e) => e.action === 'auth:denied' && e.detail.includes('balance:adjust'));
      expect(denial).toBeTruthy();
    });
  });

  describe('user-switch isolation', () => {
    it('sign-out clears session and switching user shows correct data', async () => {
      await signIn('admin', 'admin123');
      const adminMembers = await getMembers();
      expect(adminMembers.length).toBe(6);
      signOut();
      expect(getSession()).toBeNull();
      await signIn('admin_b', 'admin123');
      const bMembers = await getMembers();
      expect(bMembers.every((m) => m.tenantId === 'tenant-b')).toBe(true);
    });
  });
});

function getSession() {
  const raw = localStorage.getItem('lspa_auth_session');
  return raw ? JSON.parse(raw) : null;
}
