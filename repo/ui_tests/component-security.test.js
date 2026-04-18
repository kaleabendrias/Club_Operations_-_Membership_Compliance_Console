/**
 * Component-focused tests for high-risk interactive components.
 * Tests the service-layer contracts that MemberDrawer, Compliance encryption,
 * coupon flows, masking policy, and config hot-update depend on.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut, checkPermission } from '../src/layers/application-services/auth-service.js';
import {
  getMembers, getMemberById, adjustStoredValue, checkMemberRisk, encryptExistingMembers,
} from '../src/layers/application-services/member-service.js';
import { getCouponsForMember, issueCoupon, redeemCoupon } from '../src/layers/application-services/coupon-service.js';
import { encryptField, decryptField, getMaskedValue } from '../src/layers/application-services/compliance-service.js';
import {
  getBusinessConfig, importBusinessConfig, getRatePlans, computeTotal, lookupDictionary,
} from '../src/layers/application-services/business-config-service.js';
import { signBusinessConfig } from '../test-helpers/sign-config.js';
import { loadEntity } from '../src/layers/persistence-adapters/indexeddb-adapter.js';
import { isEncryptedEnvelope } from '../src/layers/persistence-adapters/crypto-adapter.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('MemberDrawer risk-override flow', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('adjustStoredValue on risk-blocked member returns RISK_BLOCK', async () => {
    await signIn('admin', 'admin123');
    const r = await adjustStoredValue('mbr-002', -10);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('RISK_BLOCK');
    expect(r.riskFlags).toContain('Chargeback Risk');
  });

  it('admin override succeeds for risk-blocked member', async () => {
    await signIn('admin', 'admin123');
    const r = await adjustStoredValue('mbr-002', -10, true);
    expect(r.ok).toBe(true);
  });

  it('front desk cannot override risk', async () => {
    await signIn('frontdesk', 'desk123');
    const r = await adjustStoredValue('mbr-002', -10);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('RISK_BLOCK');
    // Front desk lacks risk:override permission
    expect(checkPermission('risk:override')).toBe(false);
  });
});

describe('Coupon redeem flow with risk blocking', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('redeem blocked for risk member, override works', async () => {
    await signIn('admin', 'admin123');
    // cpn-002 belongs to mbr-002 who has risk flags
    const blocked = await redeemCoupon('cpn-002');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('RISK_BLOCK');

    const override = await redeemCoupon('cpn-002', true);
    expect(override.ok).toBe(true);
  });

  it('one-time lock prevents double redemption', async () => {
    await signIn('admin', 'admin123');
    await redeemCoupon('cpn-001');
    const r = await redeemCoupon('cpn-001');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('already been redeemed');
  });

  it('coupon issuance validates expiration strictly', async () => {
    await signIn('admin', 'admin123');
    const r = await issueCoupon('mbr-001', 10, '13/01/2026');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('month');
  });
});

describe('Encryption round-trip via compliance service', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('admin can encrypt and decrypt a value', async () => {
    await signIn('admin', 'admin123');
    const enc = await encryptField('secret-dob');
    expect(enc.iv).toBeTruthy();
    expect(enc.ciphertext).toBeTruthy();
    const dec = await decryptField(enc.iv, enc.ciphertext);
    expect(dec.plaintext).toBe('secret-dob');
  });

  it('non-admin cannot use encryption demo', async () => {
    await signIn('coach', 'coach123');
    const r = await encryptField('test');
    expect(r.error).toBeTruthy();
  });
});

describe('Role-aware masking policy', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('admin sees real DOB and storedValue', async () => {
    await signIn('admin', 'admin123');
    const members = await getMembers();
    const m = members.find((m) => m.id === 'mbr-001');
    expect(m.dob).not.toContain('**');
    expect(m.storedValue).toBeGreaterThan(0);
  });

  it('coach sees masked DOB and zero storedValue', async () => {
    await signIn('coach', 'coach123');
    const members = await getMembers();
    expect(members.length).toBeGreaterThan(0);
    for (const m of members) {
      if (m.dob !== null) expect(m.dob).toContain('**');
      expect(m.storedValue).toBe(0);
    }
  });

  it('auditor sees masked values', async () => {
    await signIn('auditor', 'audit123');
    const members = await getMembers();
    for (const m of members) {
      if (m.dob !== null) expect(m.dob).toContain('**');
      expect(m.storedValue).toBe(0);
    }
  });

  it('masking is consistent for DOB format', () => {
    expect(getMaskedValue('dob', '03/15/1990')).toBe('**/**/1990');
  });

  it('masking is consistent for storedValue', () => {
    expect(getMaskedValue('storedValue', 150)).toBe('$*.**');
  });
});

describe('IDB storage assertions — data at rest', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('members stored in IDB not localStorage', async () => {
    await signIn('admin', 'admin123');
    const idbMembers = await loadEntity('members');
    expect(idbMembers).toBeTruthy();
    expect(idbMembers.length).toBeGreaterThan(0);
    // localStorage should NOT have members
    expect(localStorage.getItem('lspa_members')).toBeNull();
  });

  it('coupons stored in IDB', async () => {
    await signIn('admin', 'admin123');
    await getCouponsForMember('mbr-001');
    const idbCoupons = await loadEntity('coupons');
    expect(idbCoupons).toBeTruthy();
  });

  it('sensitive fields are encrypted in IDB after sign-in', async () => {
    await signIn('admin', 'admin123');
    const raw = await loadEntity('members');
    for (const m of raw) {
      if (m.dob !== null && m.dob !== undefined) {
        expect(isEncryptedEnvelope(m.dob)).toBe(true);
      }
    }
  });
});

describe('Business config hot-update', () => {
  beforeEach(async () => { localStorage.clear(); sessionStorage.clear(); await clearAll(); });

  it('loads seed business config with rate plans', async () => {
    await signIn('admin', 'admin123');
    const plans = await getRatePlans();
    expect(plans.length).toBe(5);
  });

  it('admin can hot-update business config', async () => {
    await signIn('admin', 'admin123');
    const updated = await signBusinessConfig({
      version: 2,
      ratePlans: [{ id: 'p1', name: 'Custom', interval: 'monthly', amount: 199, currency: 'USD', active: true }],
      paymentMethods: [],
      taxAndFees: [],
      dictionaries: {},
    });
    const r = await importBusinessConfig(JSON.stringify(updated));
    expect(r.ok).toBe(true);
    const plans = await getRatePlans();
    expect(plans.length).toBe(1);
    expect(plans[0].name).toBe('Custom');
  });

  it('computes total with taxes', async () => {
    await signIn('admin', 'admin123');
    const result = await computeTotal(100, 'ratePlans');
    expect(result.total).toBeGreaterThan(100);
    expect(result.taxes.length).toBeGreaterThan(0);
  });

  it('dictionary lookup works', async () => {
    await signIn('admin', 'admin123');
    const cats = await lookupDictionary('classCategories');
    expect(cats).toContain('Aquatics');
  });
});
