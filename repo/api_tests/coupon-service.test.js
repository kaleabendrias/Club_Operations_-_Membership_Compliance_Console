import { describe, it, expect, beforeEach } from 'vitest';
import { signIn } from '../src/layers/application-services/auth-service.js';
import {
  getCouponsForMember, issueCoupon, redeemCoupon, resetCoupons, COUPON_VALUES,
} from '../src/layers/application-services/coupon-service.js';
import { clearAll } from '../src/layers/persistence-adapters/indexeddb-adapter.js';

describe('coupon-service API', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await clearAll();
  });

  describe('as Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('getCouponsForMember returns coupons', async () => {
      const coupons = await getCouponsForMember('mbr-001');
      expect(coupons.length).toBeGreaterThan(0);
    });

    it('issueCoupon with valid value and expiration', async () => {
      const r = await issueCoupon('mbr-001', 10, '12/31/2026');
      expect(r.ok).toBe(true);
      expect(r.coupon.value).toBe(10);
    });

    it('issueCoupon rejects invalid value', async () => {
      const r = await issueCoupon('mbr-001', 15, '12/31/2026');
      expect(r.ok).toBe(false);
    });

    it('issueCoupon rejects nonexistent member', async () => {
      const r = await issueCoupon('nonexistent', 10, '12/31/2026');
      expect(r.ok).toBe(false);
    });

    it('redeemCoupon (one-time lock)', async () => {
      const r1 = await redeemCoupon('cpn-001');
      expect(r1.ok).toBe(true);
      const r2 = await redeemCoupon('cpn-001');
      expect(r2.ok).toBe(false);
      expect(r2.error).toContain('already been redeemed');
    });

    it('redeemCoupon blocked by member risk', async () => {
      const r = await redeemCoupon('cpn-002');
      expect(r.ok).toBe(false);
      expect(r.error).toBe('RISK_BLOCK');
    });

    it('redeemCoupon with admin override bypasses risk', async () => {
      const r = await redeemCoupon('cpn-002', true);
      expect(r.ok).toBe(true);
    });

    it('redeemCoupon rejects expired coupon', async () => {
      const r = await redeemCoupon('cpn-003');
      expect(r.ok).toBe(false);
    });

    it('redeemCoupon rejects nonexistent', async () => {
      expect((await redeemCoupon('cpn-999')).ok).toBe(false);
    });

    it('resetCoupons restores seed data', async () => {
      await redeemCoupon('cpn-001');
      await resetCoupons();
      const coupons = await getCouponsForMember('mbr-001');
      const cpn = coupons.find((c) => c.id === 'cpn-001');
      expect(cpn.redeemed).toBe(false);
    });
  });

  describe('coupon expiration validation at issuance', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('rejects non-MM/DD/YYYY format', async () => {
      const r = await issueCoupon('mbr-001', 10, '2026-12-31');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('MM/DD/YYYY');
    });

    it('rejects invalid month', async () => {
      const r = await issueCoupon('mbr-001', 10, '13/01/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('month');
    });

    it('rejects invalid day for month', async () => {
      const r = await issueCoupon('mbr-001', 10, '02/30/2026');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('day');
    });

    it('rejects past date', async () => {
      const r = await issueCoupon('mbr-001', 10, '01/01/2020');
      expect(r.ok).toBe(false);
      expect(r.error).toContain('past');
    });

    it('rejects empty expiration', async () => {
      const r = await issueCoupon('mbr-001', 10, '');
      expect(r.ok).toBe(false);
    });

    it('rejects non-string expiration', async () => {
      const r = await issueCoupon('mbr-001', 10, null);
      expect(r.ok).toBe(false);
    });

    it('accepts valid future date', async () => {
      const r = await issueCoupon('mbr-001', 5, '12/31/2027');
      expect(r.ok).toBe(true);
    });
  });

  describe('edge cases as Admin', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('getCouponsForMember returns empty for nonexistent member', async () => {
      expect(await getCouponsForMember('bad-id')).toEqual([]);
    });

    it('getCouponsForMember returns empty for cross-tenant member', async () => {
      expect(await getCouponsForMember('mbr-007')).toEqual([]);
    });

    it('issueCoupon for cross-tenant member fails', async () => {
      const r = await issueCoupon('mbr-007', 5, '12/31/2026');
      expect(r.ok).toBe(false);
    });

    it('redeemCoupon for cross-tenant coupon fails', async () => {
      const r = await redeemCoupon('cpn-004');
      expect(r.ok).toBe(false);
    });
  });

  describe('as Coach (no coupon permission)', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('cannot issue coupons', async () => {
      const r = await issueCoupon('mbr-001', 5, '12/31/2026');
      expect(r.ok).toBe(false);
    });
  });

  describe('privilege escalation — non-admin cannot bypass risk block via adminOverride', () => {
    it('Front Desk cannot bypass risk block via adminOverride=true', async () => {
      await signIn('frontdesk', 'desk123');
      const r = await redeemCoupon('cpn-002', true);
      expect(r.ok).toBe(false);
      // Must not succeed — the override requires risk:override permission
      expect(r.error).not.toBe('RISK_BLOCK');
    });

    it('Admin with risk:override can override risk block', async () => {
      await signIn('admin', 'admin123');
      const r = await redeemCoupon('cpn-002', true);
      expect(r.ok).toBe(true);
    });
  });

  describe('COUPON_VALUES', () => {
    it('exports fixed values', () => {
      expect(COUPON_VALUES).toEqual([5, 10, 20]);
    });
  });
});
