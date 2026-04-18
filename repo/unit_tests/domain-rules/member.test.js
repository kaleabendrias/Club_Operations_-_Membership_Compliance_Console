import { describe, it, expect } from 'vitest';
import {
  createMember, memberFullName, canChangeTier, validateStoredValue,
  memberMatchesQuery, hasRiskBlock, TIERS, STATUSES, ID_TYPES, TIER_RULES,
} from '../../src/layers/domain-rules/member.js';

const baseMember = {
  id: 'm1', tenantId: 't', locationId: 'l', teamId: null,
  firstName: 'John', lastName: 'Doe', dob: '01/15/1990',
  idType: 'Passport', idNumber: 'DL1234567', tier: 'Standard', status: 'Active',
  points: 100, storedValue: 50, riskFlags: [], blacklisted: false,
};

describe('member domain rules', () => {
  describe('createMember', () => {
    it('creates frozen member with defaults', () => {
      const m = createMember(baseMember);
      expect(Object.isFrozen(m)).toBe(true);
      expect(m.firstName).toBe('John');
      expect(m.teamId).toBeNull();
    });
    it('freezes riskFlags array', () => {
      const m = createMember({ ...baseMember, riskFlags: ['test'] });
      expect(Object.isFrozen(m.riskFlags)).toBe(true);
    });
    it('defaults blacklisted to false', () => {
      const m = createMember({ ...baseMember, blacklisted: undefined });
      expect(m.blacklisted).toBe(false);
    });
    it('includes idNumber field', () => {
      const m = createMember(baseMember);
      expect(m.idNumber).toBe('DL1234567');
    });
    it('defaults idNumber to null when absent', () => {
      const m = createMember({ ...baseMember, idNumber: undefined });
      expect(m.idNumber).toBeNull();
    });
  });

  describe('memberFullName', () => {
    it('concatenates first and last', () => {
      expect(memberFullName(createMember(baseMember))).toBe('John Doe');
    });
  });

  describe('canChangeTier', () => {
    it('allows Standard→Plus with enough points', () => {
      expect(canChangeTier('Standard', 'Plus', 600)).toEqual({ ok: true, error: null });
    });
    it('rejects Standard→Plus without enough points', () => {
      const r = canChangeTier('Standard', 'Plus', 100);
      expect(r.ok).toBe(false);
      expect(r.error).toContain('500');
    });
    it('rejects Standard→Premium (skip upgrade)', () => {
      const r = canChangeTier('Standard', 'Premium', 9999);
      expect(r.ok).toBe(false);
    });
    it('allows Plus→Premium with enough points', () => {
      expect(canChangeTier('Plus', 'Premium', 2000).ok).toBe(true);
    });
    it('allows downgrade Premium→Standard', () => {
      expect(canChangeTier('Premium', 'Standard', 0).ok).toBe(true);
    });
    it('rejects same tier', () => {
      expect(canChangeTier('Standard', 'Standard', 0).ok).toBe(false);
    });
    it('rejects invalid current tier', () => {
      expect(canChangeTier('Invalid', 'Plus', 0).ok).toBe(false);
    });
    it('allows downgrade Plus→Standard', () => {
      expect(canChangeTier('Plus', 'Standard', 0).ok).toBe(true);
    });
  });

  describe('validateStoredValue', () => {
    it('allows adding within limit', () => {
      expect(validateStoredValue('Standard', 50, 40).ok).toBe(true);
    });
    it('rejects exceeding tier max', () => {
      const r = validateStoredValue('Standard', 50, 60);
      expect(r.ok).toBe(false);
      expect(r.error).toContain('100');
    });
    it('rejects going below zero', () => {
      expect(validateStoredValue('Standard', 10, -20).ok).toBe(false);
    });
    it('Plus tier has 500 max', () => {
      expect(validateStoredValue('Plus', 400, 100).ok).toBe(true);
      expect(validateStoredValue('Plus', 400, 200).ok).toBe(false);
    });
    it('handles unknown tier', () => {
      expect(validateStoredValue('Unknown', 0, 5).ok).toBe(false);
    });
  });

  describe('memberMatchesQuery', () => {
    const m = createMember(baseMember);
    it('matches by first name', () => {
      expect(memberMatchesQuery(m, 'john')).toBe(true);
    });
    it('matches by last name', () => {
      expect(memberMatchesQuery(m, 'doe')).toBe(true);
    });
    it('matches by DOB', () => {
      expect(memberMatchesQuery(m, '01/15')).toBe(true);
    });
    it('matches by tier', () => {
      expect(memberMatchesQuery(m, 'standard')).toBe(true);
    });
    it('matches by status', () => {
      expect(memberMatchesQuery(m, 'active')).toBe(true);
    });
    it('matches by ID type', () => {
      expect(memberMatchesQuery(m, 'passport')).toBe(true);
    });
    it('matches by member ID', () => {
      expect(memberMatchesQuery(m, 'm1')).toBe(true);
    });
    it('returns false for no match', () => {
      expect(memberMatchesQuery(m, 'zzzzz')).toBe(false);
    });
  });

  describe('hasRiskBlock', () => {
    it('returns false with no flags', () => {
      expect(hasRiskBlock(createMember(baseMember))).toBe(false);
    });
    it('returns true when blacklisted', () => {
      expect(hasRiskBlock(createMember({ ...baseMember, blacklisted: true }))).toBe(true);
    });
    it('returns true with risk flags', () => {
      expect(hasRiskBlock(createMember({ ...baseMember, riskFlags: ['Chargeback Risk'] }))).toBe(true);
    });
  });

  describe('constants', () => {
    it('TIERS has 3 entries', () => { expect(TIERS.length).toBe(3); });
    it('STATUSES has 3 entries', () => { expect(STATUSES.length).toBe(3); });
    it('ID_TYPES has 3 entries', () => { expect(ID_TYPES.length).toBe(3); });
    it('TIER_RULES is frozen', () => { expect(Object.isFrozen(TIER_RULES)).toBe(true); });
  });
});
